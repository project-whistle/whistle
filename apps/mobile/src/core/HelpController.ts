import type { SirenAdapter } from '../adapters/types';
import { ApiError, type WhistleApi } from '../api/WhistleApi';
import type { CreateEvent, Level, OwnEvent } from '../domain/types';
import { wait, type Clock } from './clock';
import { confirmed } from './confirmed';
import {
  idle,
  reduceHelp,
  type FailReason,
  type HelpAction,
  type HelpState,
  type LocationIssue,
  type PinError,
  type Problem,
} from './helpState';
import type { LocationSampler, NoSample, Sample } from './LocationSampler';
import type { PinCheck } from './PinCheck';
import type { SettingsKeeper } from './SettingsKeeper';

export const timing = {
  countdownMs: 3_000,
  /** A countdown that ends much later than planned (phone was asleep) needs a fresh press. */
  countdownGraceMs: 10_000,
  /** After this the app stops trying by itself and says that it does not know. */
  submitMaxMs: 120_000,
  pollMs: 3_000,
  pollMaxMs: 15_000,
  locationMs: 15_000,
  /** While the backend has no good position, and so cannot tell anyone. */
  noLocationMs: 5_000,
  retryMs: [1_000, 2_000, 4_000, 5_000],
  quietRetryMs: [2_000, 5_000, 15_000, 30_000],
};

type Deps = {
  api: WhistleApi;
  settings: SettingsKeeper;
  clock: Clock;
  siren: SirenAdapter;
  pin: PinCheck;
  sampler: LocationSampler;
  newId: () => string;
};

/** One call for help as it is sent. Repeating exactly this can never make a second one. */
type Call = { readonly key: string; readonly body: CreateEvent; unclear: boolean };

const at = (delays: number[], index: number) => delays[Math.min(index, delays.length - 1)]!;

/** Runs the help flow. It has no UI or platform imports. */
export class HelpController {
  private state: HelpState = idle;
  private listeners = new Set<() => void>();
  private stopCountdown: (() => void) | null = null;
  private stopPoll: (() => void) | null = null;
  private stopLocation: (() => void) | null = null;
  private pollFailures = 0;
  /** The call that may or may not have arrived. In memory only, because it can contain a position. */
  private unclear: Call | null = null;
  private looking = 0;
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
    const endsAt = clock.elapsed() + timing.countdownMs;
    this.dispatch({ type: 'pressed', level, endsAt });
    this.stopCountdown = clock.after(timing.countdownMs, () => {
      if (clock.elapsed() - endsAt > timing.countdownGraceMs) {
        this.dispatch({ type: 'submit_failed', reason: 'expired' });
        return;
      }
      this.dispatch({ type: 'countdown_finished' });
      void this.submit(level, null);
    });
  }

  cancel(): void {
    this.stopCountdown?.();
    this.dispatch({ type: 'cancelled' });
  }

  /** After an unclear result this goes on with the same call. Otherwise it makes a new one. */
  retry(): void {
    if (this.state.phase !== 'failed') return;
    const { level, reason } = this.state;
    this.dispatch({ type: 'submit_again' });
    void this.submit(level, reason === 'unknown' ? this.unclear : null);
  }

  dismissFailure(): void {
    if (this.state.phase !== 'failed') return;
    this.dispatch({ type: 'failure_dismissed' });
    // It may have arrived after all. This only looks.
    void this.findRunningEvent();
  }

  private async submit(level: Level, again: Call | null): Promise<void> {
    const { api, clock, settings } = this.deps;
    const startedAt = clock.elapsed();
    let call = again ?? this.newCall(level, await this.deps.sampler.sample());
    // Connects to a running call instead of creating one. After an unclear result there may be one.
    let look = again !== null;
    let renewed = false;
    let contradicted = false;
    const giveUp = (reason: FailReason) => {
      this.unclear = call.unclear ? call : null;
      this.dispatch({ type: 'submit_failed', reason: call.unclear ? 'unknown' : reason });
    };

    for (let attempt = 0; !this.disposed; attempt++) {
      // The phone may have slept. Then nothing goes out any more without being asked for.
      if (clock.elapsed() - startedAt >= timing.submitMaxMs) return giveUp('expired');
      try {
        if (look) {
          const running = await api.getActiveEvent();
          if (running) return this.attach(running);
          look = false;
        }
        return this.attach(await api.createEvent(call.body, call.key));
      } catch (error) {
        if (!(error instanceof ApiError)) throw error;
        // Connect to the running event. If there is none to be found after all, keep asking with
        // the same request, but slowly and not forever.
        const exists = error.code === 'ACTIVE_EVENT_EXISTS';
        if (exists || error.outcomeUnknown) call.unclear = true;
        if (exists) {
          look = true;
          if (!contradicted) {
            contradicted = true;
            continue;
          }
        }
        // The backend insists on the saved settings. Being out of date must not stop a call for
        // help, and neither may a position. This very request created nothing, so a new one may
        // follow: with fresh settings, and with the position sent later.
        const outdated = error.code === 'INVALID_INPUT' && !renewed;
        if (outdated && (await settings.reload())) {
          renewed = true;
          look = call.unclear;
          call = { ...this.newCall(level, null), unclear: call.unclear };
          continue;
        }
        if (!exists && !outdated && !error.outcomeUnknown) return giveUp('rejected');
        const problem = exists ? 'contradiction' : outdated ? 'unavailable' : problemOf(error);
        this.dispatch({ type: 'submit_problem', problem });
        const delay = error.retryAfterS !== null ? error.retryAfterS * 1000 : at(timing.retryMs, attempt);
        if (clock.elapsed() + delay - startedAt >= timing.submitMaxMs) return giveUp('expired');
        await wait(clock, delay);
      }
    }
  }

  private newCall(level: Level, sample: Sample | NoSample | null): Call {
    const { mode, friend_radius_mi, silent } = this.notifySettings();
    const body: CreateEvent = {
      level,
      mode,
      friend_radius_mi,
      silent,
      device_created_at: new Date(this.deps.clock.now()).toISOString(),
      location: typeof sample === 'object' ? (sample?.location ?? null) : null,
    };
    return { key: this.deps.newId(), body, unclear: false };
  }

  private attach(event: OwnEvent): void {
    if (this.disposed) return;
    this.unclear = null;
    this.dispatch({ type: 'attached', event, at: this.deps.clock.now() });
    if (this.state.phase !== 'active' || this.state.event.id !== event.id) return;
    this.pollFailures = 0;
    this.poll();
    // Without a position nobody nearby is told, so do not wait for the next round.
    this.sendLocations(event.id, event.location_status === 'fresh' ? timing.locationMs : 0);
  }

  private async findRunningEvent(): Promise<void> {
    const look = ++this.looking;
    const wanted = () => !this.disposed && this.looking === look && this.state.phase === 'idle';
    for (let attempt = 0; wanted(); attempt++) {
      try {
        const event = await this.deps.api.getActiveEvent();
        // Someone may have pressed a button while this was on its way.
        if (event && wanted()) this.attach(event);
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
    await this.lookUp(this.state.event.id);
    this.poll();
  }

  /**
   * Shows what the backend says about this call now. Only the word "ended" ends it. A backend that
   * does not find it may also have taken away the access, and that closes nothing.
   */
  private async lookUp(id: string): Promise<void> {
    const { api, clock } = this.deps;
    const here = () => !this.disposed && this.state.phase === 'active' && this.state.event.id === id;
    try {
      const event = await api.getEvent(id).catch((error) => {
        if (error instanceof ApiError && error.status === 404) return api.getActiveEvent();
        throw error;
      });
      if (!here()) return;
      this.pollFailures = 0;
      if (!event) this.dispatch({ type: 'event_lost' });
      else if (event.id === id) this.dispatch({ type: 'synced', event, at: clock.now() });
      else this.attach(event);
    } catch {
      if (!here()) return;
      this.pollFailures++;
      this.dispatch({ type: 'sync_lost' });
    }
  }

  private sendLocations(eventId: string, delay: number): void {
    const running = () => !this.disposed && this.state.phase === 'active' && this.state.event.id === eventId;
    this.stopLocation?.();
    this.stopLocation = this.deps.clock.after(delay, async () => {
      if (!running()) return;
      const issue = await this.sendLocation(eventId, running);
      if (!running()) return;
      this.dispatch({ type: 'location_sent', issue });
      this.sendLocations(eventId, issue ? timing.noLocationMs : timing.locationMs);
    });
  }

  /** Every try measures anew. Sending an old position again would not make it newer. */
  private async sendLocation(eventId: string, running: () => boolean): Promise<LocationIssue | null> {
    const { api, sampler, newId } = this.deps;
    const sample = await sampler.sample();
    if (typeof sample === 'string') return sample;
    if (!running()) return null;
    try {
      await api.updateLocation(eventId, sample.seq, sample.location, newId());
      return null;
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      return error.outcomeUnknown ? 'unconfirmed' : 'refused';
    }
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

  /** null means that the backend has closed the call. */
  private async disarm(id: string, pin: string): Promise<PinError | null> {
    try {
      await confirmed(this.deps, (key) => this.deps.api.disarm(id, pin, key));
      void this.deps.pin.remember(pin);
      return null;
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      // Closed on another phone. That says nothing about this PIN.
      if (error.code === 'EVENT_ENDED') return null;
      if (error.status === 404) await this.lookUp(id);
      return pinError(error);
    }
  }

  /** `current` is left out only when no PIN has been set yet. null means saved. */
  async savePin(pin: string, current?: string): Promise<PinError | null> {
    const { api, pin: check, newId } = this.deps;
    const putBack = await check.setAside();
    if (!putBack && current !== undefined) return 'storage';
    try {
      await api.setPin(current === undefined ? { pin } : { current_pin: current, pin }, newId());
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      // When it is unclear which PIN counts now, only the backend can tell.
      if (!error.outcomeUnknown || error.status === 429) await putBack?.();
      return pinError(error);
    }
    void check.remember(pin);
    return null;
  }

  /**
   * Asks the backend whether this is the PIN, by setting it to what it is. It counts wrong tries,
   * and refuses this during a call, where closing the call is the way.
   */
  async confirmPin(pin: string): Promise<PinError | 'close_call' | null> {
    if (this.state.phase === 'active') return 'close_call';
    try {
      await this.deps.api.setPin({ current_pin: pin, pin }, this.deps.newId());
    } catch (error) {
      if (error instanceof ApiError) return pinError(error);
      throw error;
    }
    void this.deps.pin.remember(pin);
    return null;
  }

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
