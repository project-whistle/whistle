import type { KeyValueStore, LocationAdapter } from '../adapters/types';
import { ApiError, type WhistleApi } from '../api/WhistleApi';
import type { Clock } from './clock';
import { freshFix } from './fix';
import { mapSquare } from './geo';
import type { SettingsKeeper } from './SettingsKeeper';

/** The backend forgets a phone after 60 seconds. */
const BEAT_MS = 25_000;
const KEY = 'device_id';

type Deps = {
  api: WhistleApi;
  settings: SettingsKeeper;
  clock: Clock;
  location: LocationAdapter;
  store: KeyValueStore;
  newId: () => string;
};

/**
 * Lets the backend know which map square this phone is in, so that it can be asked for help.
 * Only the square leaves the phone, never the position. Nothing is sent when calls are turned off.
 */
export class PresenceKeeper {
  private deviceId: string | null = null;
  private registered = false;
  private announced: boolean | null = null;
  private foreground = true;
  private disposed = false;
  private stopBeat: (() => void) | null = null;
  private unsubscribe: (() => void) | null = null;

  constructor(private readonly deps: Deps) {}

  start(): void {
    let wanted = this.wanted();
    this.unsubscribe = this.deps.settings.subscribe(() => {
      if (this.wanted() === wanted) return;
      wanted = this.wanted();
      void this.beat();
    });
    void this.beat();
  }

  dispose(): void {
    this.disposed = true;
    this.stopBeat?.();
    this.unsubscribe?.();
  }

  setForeground(foreground: boolean): void {
    if (foreground === this.foreground) return;
    this.foreground = foreground;
    this.stopBeat?.();
    if (foreground) void this.beat();
  }

  private wanted = () => this.deps.settings.getState()?.receive_alerts ?? null;

  private async beat(): Promise<void> {
    this.stopBeat?.();
    if (this.disposed || !this.foreground) return;
    const { api, clock, newId } = this.deps;
    try {
      const wanted = this.wanted();
      if (wanted) {
        const here = await freshFix(this.deps);
        if (here) {
          const id = await this.register();
          await api.enterSquare(id, mapSquare(here), newId());
          this.announced = true;
        }
      } else if (wanted === false && this.announced !== false) {
        await api.leaveSquare(newId());
        this.announced = false;
      }
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      // The backend may have dropped this phone, so introduce it again next time.
      this.registered = false;
    }
    if (this.disposed || !this.foreground) return;
    this.stopBeat?.();
    this.stopBeat = clock.after(BEAT_MS, () => void this.beat());
  }

  private async register(): Promise<string> {
    const { api, store, newId } = this.deps;
    this.deviceId ??= (await store.get(KEY).catch(() => null)) ?? newId();
    if (!this.registered) {
      await store.set(KEY, this.deviceId).catch(() => undefined);
      await api.registerDevice(this.deviceId, newId());
      this.registered = true;
    }
    return this.deviceId;
  }

  static forget = (store: KeyValueStore) => store.remove(KEY);
}
