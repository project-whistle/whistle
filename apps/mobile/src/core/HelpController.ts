import type { LocationAdapter, SirenAdapter } from '../adapters/types';
import { ApiError, type WhistleApi } from '../api/WhistleApi';
import type { CreateEvent, ExactLocation, Level, OwnEvent } from '../domain/types';
import { wait, type Clock } from './clock';
import { confirmed } from './confirmed';
import { idle, reduceHelp, type HelpAction, type HelpState, type LocationIssue, type PinError, type Problem } from './helpState';
import type { LocationSequence } from './LocationSequence';
import type { PinCheck } from './PinCheck';
import type { SettingsKeeper } from './SettingsKeeper';

export const timing = {
  countdownMs: 3_000,
  /** A countdown that ends much later than planned (phone was asleep) needs a fresh press. */
  countdownGraceMs: 10_000,
  /** After this the app stops trying by itself and says that it does not know. */
  submitMaxMs: 120_000,
  locationWaitMs: 2_000,
  pollMs: 3_000,
  pollMaxMs: 15_000,
  locationMs: 15_000,
  retryMs: [1_000, 2_000, 4_000, 5_000],
  quietRetryMs: [2_000, 5_000, 15_000, 30_000],
};

type Deps = {
  api: WhistleApi;
  settings: SettingsKeeper;
  clock: Clock;
  location: LocationAdapter;
  siren: SirenAdapter;
  pin: PinCheck;
  sequence: LocationSequence;
  newId: () => string;
};

const at = (delays: number[], index: number) => delays[Math.min(index, delays.length - 1)]!;

/** Runs the help flow. It has no UI or platform imports. */
export class HelpController {
  private state: HelpState = idle;
  private listeners = new Set<() => void>();
  private stopCountdown: (() => void) | null = null;
  private stopPoll: (() => void) | null = null;
  private stopLocation: (() => void) | null = null;
  private pollFailures = 0;
  private foreground = true;
  private disposed = false;

  constructor(private readonly deps: Deps) {}

  getState = (): HelpState => this.state;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  /** The main screen does not wait for this: its buttons work right away. */
  start(): void {
    void this.deps.settings.load();
    void this.findRunningEvent();
  }

  dispose(): void {
    this.disposed = true;
    this.stopCountdown?.();
    this.stopPoll?.();
    this.stopLocation?.();
    this.deps.siren.stop();
    this.listeners.clear();
  }

  setForeground(foreground: boolean): void {
    if (foreground === this.foreground) return;
    this.foreground = foreground;
    this.stopPoll?.();
    if (!foreground) return;
    if (this.state.phase === 'active') this.poll();
    else if (this.state.phase === 'idle') void this.findRunningEvent();
  }

  // Asking for help

  press(level: Level): void {
    if (this.state.phase !== 'idle') return;
    const { clock } = this.deps;
    const endsAt = clock.now() + timing.countdownMs;
    const pressedAt = clock.elapsed();
    this.dispatch({ type: 'pressed', level, endsAt });
    this.stopCountdown = clock.after(timing.countdownMs, () => {
      if (clock.elapsed() - pressedAt > timing.countdownMs + timing.countdownGraceMs) {
        this.dispatch({ type: 'submit_failed', reason: 'expired' });
        return;
      }
      this.dispatch({ type: 'countdown_finished' });
      void this.submit(level, false);
    });
  }

  cancel(): void {
    this.stopCountdown?.();
    this.dispatch({ type: 'cancelled' });
  }

  retry(): void {
    if (this.state.phase !== 'failed') return;
    const { level } = this.state;
    this.dispatch({ type: 'submit_again' });
    void this.submit(level, true);
  }

  dismissFailure(): void {
    this.dispatch({ type: 'failure_dismissed' });
  }

  /**
   * `lookFirst` asks for a running event before creating one. After an unclear result there may
   * already be one, and then the app connects to it and creates nothing.
   */
  private async submit(level: Level, lookFirst: boolean): Promise<void> {
    const { api, clock, newId } = this.deps;
    const startedAt = clock.elapsed();
    const device_created_at = new Date(clock.now()).toISOString();
    const location = await this.currentLocation();
    const request = () => {
      const { mode, friend_radius_mi, silent } = this.notifySettings();
      const body: CreateEvent = {
        level,
        mode,
        friend_radius_mi,
        silent,
        device_created_at,
        location,
      };
      return { key: newId(), body };
    };
    let { key, body } = request();
    let look = lookFirst;
    let settingsChecked = false;
    let contradicted = false;

    for (let attempt = 0; !this.disposed; attempt++) {
      try {
        if (look) {
          const running = await api.getActiveEvent();
          if (running) return this.attach(running);
          look = false;
        }
        return this.attach(await api.createEvent(body, key));
      } catch (error) {
        if (!(error instanceof ApiError)) throw error;
        // Connect to the running event. If there is none to be found after all, keep asking with
        // the same request, but slowly and not forever.
        const exists = error.code === 'ACTIVE_EVENT_EXISTS';
        if (exists) {
          look = true;
          if (!contradicted) {
            contradicted = true;
            continue;
          }
        }
        // The backend insists on the saved settings. Being out of date must not stop a call for
        // help: nothing was created, so fetch them and ask again as a new request.
        if (error.code === 'INVALID_INPUT' && !settingsChecked) {
          settingsChecked = true;
          await this.deps.settings.load();
          ({ key, body } = request());
          continue;
        }
        if (!exists && !error.outcomeUnknown) {
          const expired = error.code === 'STALE_REQUEST' || error.code === 'STALE_LOCATION';
          this.dispatch({ type: 'submit_failed', reason: expired ? 'expired' : 'rejected' });
          return;
        }
        this.dispatch({ type: 'submit_problem', problem: exists ? 'contradiction' : problemOf(error) });
        const delay = error.retryAfterS !== null ? error.retryAfterS * 1000 : at(timing.retryMs, attempt);
        if (clock.elapsed() + delay - startedAt >= timing.submitMaxMs) {
          this.dispatch({ type: 'submit_failed', reason: 'unknown' });
          return;
        }
        await wait(clock, delay);
      }
    }
  }

  private attach(event: OwnEvent): void {
    if (this.disposed) return;
    this.dispatch({ type: 'attached', event, at: this.deps.clock.now() });
    if (this.state.phase !== 'active') return;
    this.pollFailures = 0;
    this.poll();
    // Without a position nobody nearby is told, so do not wait for the next round.
    this.sendLocations(event.id, event.location_status === 'fresh' ? timing.locationMs : 0);
  }

  private async findRunningEvent(): Promise<void> {
    for (let attempt = 0; !this.disposed && this.state.phase === 'idle'; attempt++) {
      try {
        const event = await this.deps.api.getActiveEvent();
        // Someone may have pressed a button while this was on its way.
        if (event && this.state.phase === 'idle') this.attach(event);
        return;
      } catch {
        await wait(this.deps.clock, at(timing.quietRetryMs, attempt));
      }
    }
  }

  // Following a running event

  private poll(): void {
    this.stopPoll?.();
    if (!this.foreground || this.disposed || this.state.phase !== 'active') return;
    const delay = Math.min(timing.pollMs * 2 ** this.pollFailures, timing.pollMaxMs);
    this.stopPoll = this.deps.clock.after(delay, () => void this.sync());
  }

  private async sync(): Promise<void> {
    if (this.state.phase !== 'active') return;
    const { id } = this.state.event;
    try {
      const event = await this.deps.api.getEvent(id);
      this.pollFailures = 0;
      this.dispatch({ type: 'synced', event, at: this.deps.clock.now() });
    } catch {
      this.pollFailures++;
      this.dispatch({ type: 'sync_lost' });
    }
    this.poll();
  }

  private sendLocations(eventId: string, delay = timing.locationMs): void {
    const running = () => !this.disposed && this.state.phase === 'active' && this.state.event.id === eventId;
    this.stopLocation?.();
    this.stopLocation = this.deps.clock.after(delay, async () => {
      if (!running()) return;
      const location = await this.currentLocation();
      if (location && running()) {
        const issue = await this.sendLocation(eventId, location);
        if (running()) this.dispatch({ type: 'location_sent', issue });
      }
      if (running()) this.sendLocations(eventId);
    });
  }

  private async sendLocation(eventId: string, location: ExactLocation): Promise<LocationIssue | null> {
    const { api, sequence, newId } = this.deps;
    try {
      await api.updateLocation(eventId, await sequence.next(), location, newId());
      return null;
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      return error.code === 'STALE_LOCATION' ? 'refused' : 'unconfirmed';
    }
  }

  private currentLocation() {
    const { clock, location } = this.deps;
    return Promise.race([location.current().catch(() => null), wait(clock, timing.locationWaitMs).then(() => null)]);
  }

  // Closing

  openDisarm = () => this.dispatch({ type: 'disarm_opened' });
  dismissDisarm = () => this.dispatch({ type: 'disarm_dismissed' });

  async submitPin(pin: string): Promise<void> {
    if (this.state.phase !== 'active' || this.state.disarm.step !== 'entering') return;
    const { id } = this.state.event;
    this.dispatch({ type: 'pin_submitted' });
    const error = await this.disarm(id, pin);
    if (this.disposed) return;
    this.dispatch(error ? { type: 'pin_refused', error } : { type: 'pin_accepted' });
  }

  private notifySettings = () =>
    this.deps.settings.getState() ?? { mode: 'B' as const, friend_radius_mi: 5, silent: false };

  /** null means the event has ended. */
  private async disarm(id: string, pin: string): Promise<PinError | null> {
    try {
      await confirmed(this.deps, (key) => this.deps.api.disarm(id, pin, key));
      await this.deps.pin.remember(pin);
      return null;
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      return error.code === 'EVENT_ENDED' || error.status === 404 ? null : pinError(error);
    }
  }

  /** `current` is left out only when no PIN has been set yet. null means saved. */
  async savePin(pin: string, current?: string): Promise<PinError | null> {
    try {
      await this.deps.api.setPin(
        current === undefined ? { pin } : { current_pin: current, pin },
        this.deps.newId(),
      );
      await this.deps.pin.remember(pin);
      return null;
    } catch (error) {
      if (error instanceof ApiError) return pinError(error);
      throw error;
    }
  }

  /**
   * Asks the backend whether this is the PIN, by setting it to what it is. It counts wrong tries,
   * and refuses this during a call, where closing the call is the way.
   */
  confirmPin = async (pin: string): Promise<PinError | 'close_call' | null> =>
    this.state.phase === 'active' ? 'close_call' : this.savePin(pin, pin);

  private dispatch(action: HelpAction): void {
    const before = this.state;
    this.state = reduceHelp(before, action);
    if (this.state === before) return;
    if (this.state.phase === 'active' && before.phase !== 'active') {
      if (!this.notifySettings().silent) {
        this.deps.siren.start(this.state.event.level === 'help_now' ? 'continuous' : 'intermittent');
      }
    } else if (before.phase === 'active' && this.state.phase !== 'active') {
      this.deps.siren.stop();
    }
    this.listeners.forEach((listener) => listener());
  }
}

function problemOf(error: ApiError): Problem {
  if (error.status === 429) return 'busy';
  return error.kind === 'http' ? 'unavailable' : error.kind;
}

function pinError(error: ApiError): PinError {
  if (error.status === 429) return 'too_many';
  return error.status === 403 ? 'wrong' : 'unconfirmed';
}
