import type { LocationAdapter } from '../adapters/types';
import { ApiError, type WhistleApi } from '../api/WhistleApi';
import type { LocationClock, LocationSample } from '../domain/types';
import { wait, type Clock } from './clock';
import { FRESH_MS, freshFix } from './fix';

export const sampling = {
  /** A call for help never waits longer than this for a position. */
  waitMs: 2_000,
  /** The backend counts a position as at least as old as its anchor, so an old anchor is a waste. */
  reuseMs: 5_000,
};

type Anchor = { id: string; askedAt: number; receivedAt: number; goodUntil: number };
type Deps = { api: WhistleApi; clock: Clock; location: LocationAdapter };

/** `unconfirmed`: the backend did not tell the time. `missing`: the phone gives no usable position. */
export type NoSample = 'unconfirmed' | 'missing';

/**
 * Measures positions in a way that lets the backend see how old they are at most: first an anchor
 * from the backend, then a position measured after it. A phone with the wrong time of day works
 * like any other. When the age cannot be proven there is no sample, never a guess.
 */
export class LocationSampler {
  private anchor: Anchor | null = null;
  private asking: Promise<Anchor> | null = null;
  /** The backend wants no more questions until then. */
  private blockedUntil = -Infinity;

  constructor(private readonly deps: Deps) {}

  /** `renew` also gets a new anchor, for example after a position was refused. */
  async sample(renew = false): Promise<LocationSample | NoSample> {
    let result: LocationSample | NoSample = 'unconfirmed';
    const take = async () => {
      const anchor = await this.freshAnchor(renew);
      result = 'missing';
      const fix = await freshFix(this.deps, anchor.receivedAt);
      const now = this.deps.clock.elapsed();
      if (!fix || now >= anchor.goodUntil) return;
      const { lat, lng, accuracy_m, takenAt } = fix;
      result = { lat, lng, accuracy_m, age_ms: Math.ceil(now - takenAt), time_anchor: anchor.id };
    };
    await Promise.race([take().catch(() => undefined), wait(this.deps.clock, sampling.waitMs)]);
    return result;
  }

  private freshAnchor(renew: boolean): Promise<Anchor> {
    const now = this.deps.clock.elapsed();
    const blocked = now < this.blockedUntil;
    const { anchor } = this;
    // While blocked, an older one still proves something: the position is at most that old.
    if (anchor && (blocked ? now < anchor.goodUntil : !renew && now - anchor.askedAt < sampling.reuseMs)) {
      return Promise.resolve(anchor);
    }
    if (blocked) return Promise.reject(new Error('blocked'));
    this.asking ??= this.ask().finally(() => (this.asking = null));
    return this.asking;
  }

  private async ask(): Promise<Anchor> {
    const { api, clock } = this.deps;
    const askedAt = clock.elapsed();
    let answer: LocationClock;
    try {
      answer = await api.getLocationClock();
    } catch (error) {
      if (error instanceof ApiError && error.retryAfterS) {
        this.blockedUntil = clock.elapsed() + error.retryAfterS * 1000;
      }
      throw error;
    }
    const goodUntil = askedAt + Math.min(answer.expires_in_ms, FRESH_MS);
    this.anchor = { id: answer.time_anchor, askedAt, receivedAt: clock.elapsed(), goodUntil };
    return this.anchor;
  }
}
