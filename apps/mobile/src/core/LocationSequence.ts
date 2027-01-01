import type { KeyValueStore } from '../adapters/types';
import type { Clock } from './clock';

const KEY = 'location-seq';

/**
 * Numbers the positions of a call. The backend drops any number that is not higher than the last
 * one. Seconds make it grow across phones and restarts, and the saved number keeps it growing when
 * the phone's clock is set back.
 */
export class LocationSequence {
  private last = 0;

  constructor(private readonly deps: { clock: Clock; store: KeyValueStore }) {}

  async next(): Promise<number> {
    const { clock, store } = this.deps;
    const saved = Number(await store.get(KEY).catch(() => null));
    const before = Math.max(this.last, Number.isSafeInteger(saved) ? saved : 0);
    this.last = Math.max(before + 1, Math.floor(clock.now() / 1000));
    await store.set(KEY, String(this.last)).catch(() => undefined);
    return this.last;
  }

  static forget = (store: KeyValueStore) => store.remove(KEY);
}
