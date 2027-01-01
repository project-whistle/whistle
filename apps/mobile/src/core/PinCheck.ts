import type { KeyValueStore, SlowHash } from '../adapters/types';
import type { Clock } from './clock';

const KEY = 'pin-check';
const VERSION = 2;
const TRIES = 5;
const WAIT_MS = 60_000;

type Saved = { version: number; salt: string; hash: string; wrong: number };
type Deps = { clock: Clock; store: KeyValueStore; slowHash: SlowHash; newId: () => string };

/** `unavailable`: this phone cannot tell, whatever the reason. It never counts as right. */
export type PinResult = 'wrong' | 'too_many' | 'unavailable' | null;

/**
 * Checks the PIN on the phone itself, because a whistle has to stop without a connection too. Only
 * the backend decides about closing a call, and neither calling nor whistling ever waits for this.
 */
export class PinCheck {
  private last: Promise<unknown> = Promise.resolve();
  private lockedAt: number | null = null;

  constructor(private readonly deps: Deps) {}

  /** Only after the backend accepted it. When saving fails, this phone asks the backend from then on. */
  remember(pin: string): Promise<void> {
    return this.inTurn(async () => {
      const salt = this.deps.newId();
      await this.save({ version: VERSION, salt, hash: await this.deps.slowHash(pin, salt), wrong: 0 });
      this.lockedAt = null;
    }).catch(() => undefined);
  }

  /**
   * Before the PIN changes, so that the old one cannot go on working here. Gives a way to put it
   * back, or null when the phone's storage refuses.
   */
  setAside(): Promise<(() => Promise<void>) | null> {
    const { store } = this.deps;
    return this.inTurn(async () => {
      const text = await store.get(KEY);
      await store.remove(KEY);
      return () => this.inTurn(async () => void (text && (await store.set(KEY, text)))).catch(() => undefined);
    }).catch(() => null);
  }

  /** null means right. */
  check(pin: string): Promise<PinResult> {
    return this.inTurn(async (): Promise<PinResult> => {
      const { clock, slowHash } = this.deps;
      const saved = await this.read();
      let { wrong } = saved;
      if (wrong >= TRIES) {
        // After a restart nobody knows how long it has been, so the wait starts over.
        this.lockedAt ??= clock.elapsed();
        if (clock.elapsed() - this.lockedAt < WAIT_MS) return 'too_many';
        wrong = 0;
      }
      // Counted first. Without a saved count there is no comparison.
      await this.save({ ...saved, wrong: wrong + 1 });
      this.lockedAt = null;
      if ((await slowHash(pin, saved.salt)) === saved.hash) {
        await this.save({ ...saved, wrong: 0 }).catch(() => undefined);
        return null;
      }
      if (wrong + 1 >= TRIES) this.lockedAt = clock.elapsed();
      return 'wrong';
    }).catch(() => 'unavailable' as const);
  }

  /** One after the other, so that tries at the same moment are all counted. */
  private inTurn<T>(task: () => Promise<T>): Promise<T> {
    const result = this.last.then(task);
    this.last = result.catch(() => undefined);
    return result;
  }

  /** Throws when there is nothing, or nothing that makes sense. */
  private async read(): Promise<Saved> {
    const { version, salt, hash, wrong } = JSON.parse((await this.deps.store.get(KEY)) ?? '{}') as Partial<Saved>;
    const valid =
      version === VERSION &&
      typeof salt === 'string' &&
      salt !== '' &&
      typeof hash === 'string' &&
      /^[0-9a-f]{64}$/.test(hash) &&
      typeof wrong === 'number' &&
      Number.isInteger(wrong) &&
      wrong >= 0 &&
      wrong <= TRIES;
    if (!valid) throw new Error('No usable record');
    return { version, salt, hash, wrong };
  }

  private save = (saved: Saved) => this.deps.store.set(KEY, JSON.stringify(saved));

  static forget = (store: KeyValueStore) => store.remove(KEY);
}
