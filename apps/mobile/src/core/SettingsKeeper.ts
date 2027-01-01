import type { KeyValueStore } from '../adapters/types';
import { asSettings } from '../api/decode';
import { ApiError, type WhistleApi } from '../api/WhistleApi';
import type { Settings, SettingsChange } from '../domain/types';
import type { Clock } from './clock';
import { actionError, confirmed, type ActionError } from './confirmed';
import { Store } from './Store';

type Deps = { api: WhistleApi; clock: Clock; store: KeyValueStore; newId: () => string };

const KEY = 'settings';

/**
 * The settings as the backend last confirmed them, or null while they are unknown. The phone keeps
 * a copy: someone who chose to call silently must not be given away by a whistle just because
 * the app started without a connection.
 */
export class SettingsKeeper extends Store<Settings | null> {
  constructor(private readonly deps: Deps) {
    super(null);
  }

  async load(): Promise<Settings | null> {
    if (!this.getState()) await this.restore();
    await this.reload();
    return this.getState();
  }

  /** false when the backend did not answer, so that these may still be out of date. */
  async reload(): Promise<boolean> {
    try {
      this.keep(await this.deps.api.getSettings());
      return true;
    } catch (error) {
      actionError(error);
      return false;
    }
  }

  /** null means changed. */
  async change(change: SettingsChange): Promise<ActionError | null> {
    const settings = this.getState() ?? (await this.load());
    if (!settings) return 'unconfirmed';
    try {
      try {
        await this.send(settings.version, change);
      } catch (error) {
        // Changed on another phone in the meantime. Put this change on top of that.
        if (!(error instanceof ApiError) || error.code !== 'REVISION_CONFLICT') throw error;
        const latest = await this.deps.api.getSettings();
        await this.send(latest.version, change);
      }
      return null;
    } catch (error) {
      const result = actionError(error);
      void this.load();
      return result;
    }
  }

  private async send(version: number, change: SettingsChange) {
    this.keep(await confirmed(this.deps, (key) => this.deps.api.changeSettings(version, change, key)));
  }

  private keep(settings: Settings) {
    this.set(settings);
    void this.deps.store.set(KEY, JSON.stringify(settings)).catch(() => undefined);
  }

  private async restore() {
    try {
      const saved = await this.deps.store.get(KEY);
      if (saved && !this.getState()) this.set(asSettings(JSON.parse(saved)));
    } catch {
      // Unreadable is the same as not saved.
    }
  }

  static forget = (store: KeyValueStore) => store.remove(KEY);
}
