import type { KeyValueStore, LocationAdapter, SirenAdapter } from '../adapters/types';
import { ApiError, type WhistleApi } from '../api/WhistleApi';
import type { CreateEvent, Level, NotifySettings, OwnEvent } from '../domain/types';
import { wait, type Clock } from './clock';
import { idle, reduceHelp, type HelpAction, type HelpState, type PinError, type Problem } from './helpState';

export const timing = {
  countdownMs: 3_000,
  /** A countdown that ends much later than planned (phone was asleep) needs a fresh press. */
  countdownGraceMs: 10_000,
  /** The backend refuses requests older than this. */
  createMaxAgeMs: 120_000,
  locationWaitMs: 2_000,
  pollMs: 3_000,
  pollMaxMs: 15_000,
  locationMs: 15_000,
  retryMs: [1_000, 2_000, 4_000, 5_000],
  quietRetryMs: [2_000, 5_000, 15_000, 30_000],
  pinRetries: 2,
  pinStepMs: 700,
};

export const MASK_KEY = 'closed_event';

type Deps = {
  api: WhistleApi;
  clock: Clock;
  store: KeyValueStore;
  location: LocationAdapter;
  siren: SirenAdapter;
  newId: () => string;
};

const at = (delays: number[], index: number) => delays[Math.min(index, delays.length - 1)]!;

/**
 * Runs the help flow. It has no UI or platform imports.
 *
 * `mask` is the id of an event this phone closed with an accepted PIN. The backend answers
 * the real and the decoy PIN alike, so right after closing the app cannot tell which one it
 * was. It shows "closed" at once, then quietly asks whether the event is still running. If it
 * is, the mask stays, and every restart, resume or reconnect keeps showing the normal screen.
 */
export class HelpController {
  private state: HelpState = idle;
  private listeners = new Set<() => void>();
  private mask: string | null = null;
  private settings: NotifySettings = { mode: 'B', friend_radius_mi: 5, silent: false };
  private stopCountdown: (() => void) | null = null;
  private stopPoll: (() => void) | null = null;
  private stopLocation: (() => void) | null = null;
  private pollFailures = 0;
  private locationSeq = 0;
  private foreground = true;
  private disposed = false;
  private verifying: Promise<boolean> | null = null;

  constructor(private readonly deps: Deps) {}

  getState = (): HelpState => this.state;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  /** For the developer panel only. No ordinary screen may read this. */
  inspect = () => ({ maskedEventId: this.mask });

  /**
   * Resolves once the mask is known, which must happen before the first screen is drawn.
   * Everything that needs the network goes on in the background.
   */
  async start(): Promise<void> {
    this.mask = await this.deps.store.get(MASK_KEY).catch(() => null);
    if (this.disposed) return;
    this.deps.api.getSettings().then(
      (settings) => (this.settings = settings),
      () => undefined,
    );
    if (this.mask) {
      this.sendLocations(this.mask);
      void this.verifyMask();
    } else {
      void this.findRunningEvent();
    }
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
    else if (this.mask) void this.verifyMask();
    else if (this.state.phase === 'idle') void this.findRunningEvent();
  }

  // Asking for help

  press(level: Level): void {
    if (this.state.phase !== 'idle') return;
    const { clock } = this.deps;
    const endsAt = clock.now() + timing.countdownMs;
    this.dispatch({ type: 'pressed', level, endsAt });
    this.stopCountdown = clock.after(timing.countdownMs, () => {
      if (clock.now() - endsAt > timing.countdownGraceMs) {
        this.dispatch({ type: 'submit_failed', reason: 'expired' });
        return;
      }
      this.dispatch({ type: 'countdown_finished' });
      void this.submit(level, this.mask !== null);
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
   * `lookFirst` asks for a running event before creating one: after an unclear result, or
   * when a masked event may still be running. Then the app reconnects and creates nothing.
   */
  private async submit(level: Level, lookFirst: boolean): Promise<void> {
    const { api, clock, newId } = this.deps;
    const startedAt = clock.now();
    const key = newId();
    const body: CreateEvent = {
      level,
      mode: this.settings.mode,
      friend_radius_mi: this.settings.friend_radius_mi,
      silent: this.settings.silent,
      device_created_at: new Date(startedAt).toISOString(),
      location: await this.currentLocation(),
    };
    let look = lookFirst;

    for (let attempt = 0; !this.disposed; attempt++) {
      try {
        if (look) {
          const running = await api.getActiveEvent();
          if (running) return await this.attach(running);
          await this.clearMask();
          look = false;
        }
        return await this.attach(await api.createEvent(body, key));
      } catch (error) {
        if (!(error instanceof ApiError)) throw error;
        if (error.code === 'ACTIVE_EVENT_EXISTS') {
          look = true;
          continue;
        }
        if (!error.outcomeUnknown) {
          const expired = error.code === 'STALE_REQUEST' || error.code === 'STALE_LOCATION';
          this.dispatch({ type: 'submit_failed', reason: expired ? 'expired' : 'rejected' });
          return;
        }
        this.dispatch({ type: 'submit_problem', problem: problemOf(error) });
        const delay = error.retryAfterS !== null ? error.retryAfterS * 1000 : at(timing.retryMs, attempt);
        if (clock.now() + delay - startedAt >= timing.createMaxAgeMs) {
          this.dispatch({ type: 'submit_failed', reason: 'unknown' });
          return;
        }
        await wait(clock, delay);
      }
    }
  }

  private async attach(event: OwnEvent): Promise<void> {
    await this.clearMask();
    if (this.disposed) return;
    this.dispatch({ type: 'attached', event, at: this.deps.clock.now() });
    if (this.state.phase !== 'active') return;
    this.pollFailures = 0;
    this.poll();
    this.sendLocations(event.id);
  }

  private async findRunningEvent(): Promise<void> {
    for (let attempt = 0; !this.disposed && !this.mask && this.state.phase === 'idle'; attempt++) {
      try {
        const event = await this.deps.api.getActiveEvent();
        // Someone may have pressed or closed something while this was on its way.
        if (event && !this.mask && this.state.phase === 'idle') await this.attach(event);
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

  /** Keeps going under a mask: help is still on its way and needs a fresh position. */
  private sendLocations(eventId: string): void {
    this.stopLocation?.();
    this.stopLocation = this.deps.clock.after(timing.locationMs, async () => {
      const running = this.mask ?? (this.state.phase === 'active' ? this.state.event.id : null);
      if (this.disposed || running !== eventId) return;
      const location = await this.currentLocation();
      if (location) {
        // Whole seconds keep growing across restarts, so an old seq is never reused.
        this.locationSeq = Math.max(this.locationSeq + 1, Math.floor(this.deps.clock.now() / 1000));
        await this.deps.api
          .updateLocation(eventId, this.locationSeq, location, this.deps.newId())
          .catch(() => undefined);
      }
      if (!this.disposed && (this.mask === eventId || this.state.phase === 'active')) this.sendLocations(eventId);
    });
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
    if (error) {
      this.dispatch({ type: 'pin_refused', error });
      return;
    }
    // Saved before the screen changes, and for both PINs: a restart from here on stays quiet.
    this.mask = id;
    await this.deps.store.set(MASK_KEY, id).catch(() => undefined);
    this.stopPoll?.();
    this.dispatch({ type: 'pin_accepted' });
    void this.verifyMask();
  }

  /** null means accepted, by either PIN. */
  private async disarm(id: string, pin: string): Promise<PinError | null> {
    const key = this.deps.newId();
    for (let attempt = 0; ; attempt++) {
      try {
        await this.deps.api.disarm(id, pin, key);
        return null;
      } catch (error) {
        if (!(error instanceof ApiError)) throw error;
        if (error.code === 'EVENT_ENDED' || error.status === 404) return null;
        if (error.status === 429) return 'too_many';
        if (error.status === 403) return 'wrong';
        if (!error.outcomeUnknown || attempt >= timing.pinRetries) return 'unconfirmed';
        await wait(this.deps.clock, at(timing.retryMs, attempt));
      }
    }
  }

  /** Quietly finds out whether the closed event really ended. True when it did. */
  private verifyMask(): Promise<boolean> {
    this.verifying ??= this.runVerifyMask().finally(() => (this.verifying = null));
    return this.verifying;
  }

  private async runVerifyMask(): Promise<boolean> {
    for (let attempt = 0; !this.disposed && this.mask; attempt++) {
      try {
        const running = await this.deps.api.getActiveEvent();
        if (running?.id === this.mask) return false;
        await this.clearMask();
      } catch {
        await wait(this.deps.clock, at(timing.quietRetryMs, attempt));
      }
    }
    return true;
  }

  private async clearMask(): Promise<void> {
    if (!this.mask) return;
    this.mask = null;
    await this.deps.store.remove(MASK_KEY).catch(() => undefined);
  }

  // Changing PINs in settings

  /**
   * First step of a PIN change. It reports nothing, whatever was typed, because any
   * difference would show an onlooker that help is still running. With the real PIN it also
   * ends an event that only looks closed. Wrong input surfaces later, when saving fails.
   */
  async confirmCurrentPin(pin: string): Promise<void> {
    const check = async () => {
      if (!this.mask) return;
      if ((await this.disarm(this.mask, pin)) === null) await this.verifyMask();
    };
    await Promise.all([check().catch(() => undefined), wait(this.deps.clock, timing.pinStepMs)]);
  }

  /** False for every kind of failure, on purpose without a reason. */
  async savePins(change: { current?: string; pin: string; decoy: string | null }): Promise<boolean> {
    try {
      await this.deps.api.setPins(
        {
          ...(change.current === undefined ? {} : { current_pin: change.current }),
          pin: change.pin,
          decoy_pin: change.decoy,
        },
        this.deps.newId(),
      );
      return true;
    } catch (error) {
      if (error instanceof ApiError) return false;
      throw error;
    }
  }

  private dispatch(action: HelpAction): void {
    const before = this.state;
    this.state = reduceHelp(before, action);
    if (this.state === before) return;
    if (this.state.phase === 'active' && before.phase !== 'active') {
      if (!this.settings.silent) {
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
