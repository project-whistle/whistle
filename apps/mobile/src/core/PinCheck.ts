import type { KeyValueStore } from '../adapters/types';
import type { Clock } from './clock';
import type { PinError } from './helpState';

const KEY = 'pin-check';
const TRIES = 5;
const WAIT_MS = 60_000;

type Saved = { salt: string; digest: string; wrong: number; until: number };
type Deps = { clock: Clock; store: KeyValueStore; digest: (text: string) => Promise<string>; newId: () => string };

/**
 * Checks the PIN on the phone itself, because a whistle has to stop without a connection too. Only
 * the backend decides about closing a call. A PIN of six digits can be guessed from its digest, so
 * the protection is the phone's keychain and the limit on tries.
 */
export class PinCheck {
  constructor(private readonly deps: Deps) {}

  /** After the backend accepted it. */
  async remember(pin: string): Promise<void> {
    const salt = this.deps.newId();
    await this.save({ salt, digest: await this.deps.digest(salt + pin), wrong: 0, until: 0 });
  }

  /** null means right. */
  async check(pin: string): Promise<PinError | null> {
    const saved = await this.read();
    // Never seen on this phone: a whistle that nobody can stop would be worse.
    if (!saved) return null;
    const now = this.deps.clock.now();
    if (now < saved.until) return 'too_many';
    if ((await this.deps.digest(saved.salt + pin)) === saved.digest) {
      await this.save({ ...saved, wrong: 0, until: 0 });
      return null;
    }
    const wrong = saved.wrong + 1;
    await this.save({ ...saved, wrong, until: wrong >= TRIES ? now + WAIT_MS : 0 });
    return 'wrong';
  }

  private async read(): Promise<Saved | null> {
    try {
      const text = await this.deps.store.get(KEY);
      return text ? (JSON.parse(text) as Saved) : null;
    } catch {
      return null;
    }
  }

  private save = (saved: Saved) => this.deps.store.set(KEY, JSON.stringify(saved)).catch(() => undefined);

  static forget = (store: KeyValueStore) => store.remove(KEY);
}
