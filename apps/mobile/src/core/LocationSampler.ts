import type { LocationAdapter } from '../adapters/types';
import type { WhistleApi } from '../api/WhistleApi';
import type { LocationClock, LocationSample } from '../domain/types';
import { wait, type Clock } from './clock';
import { FRESH_MS, freshFix } from './fix';

export const sampling = {
  /** A call for help never waits longer than this for a position. */
  waitMs: 2_000,
  /** The backend counts a position as at least as old as its anchor, so an old anchor is a waste. */
  reuseMs: 5_000,
};

type Anchor = LocationClock & { askedAt: number; receivedAt: number };
type Deps = { api: WhistleApi; clock: Clock; location: LocationAdapter };

export type Sample = { seq: number; location: LocationSample };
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
  private lastSeq = 0;

  constructor(private readonly deps: Deps) {}

  async sample(): Promise<Sample | NoSample> {
    let result: Sample | NoSample = 'unconfirmed';
    const take = async () => {
      const anchor = await this.freshAnchor();
      result = 'missing';
      const fix = await freshFix(this.deps, anchor.receivedAt);
      const now = this.deps.clock.elapsed();
      if (!fix || now - anchor.askedAt >= Math.min(anchor.expires_in_ms, FRESH_MS)) return;
      const { lat, lng, accuracy_m, takenAt } = fix;
      const age_ms = Math.ceil(now - takenAt);
      result = {
        seq: this.nextSeq(anchor),
        location: { lat, lng, accuracy_m, age_ms, time_anchor: anchor.time_anchor },
      };
    };
    await Promise.race([take().catch(() => undefined), wait(this.deps.clock, sampling.waitMs)]);
    return result;
  }

  /**
   * Counts in milliseconds of the backend's time. So it keeps growing after a restart, on a new
   * phone and with two phones at once, without anything having to be saved.
   */
  private nextSeq({ server_ms, receivedAt }: Anchor): number {
    const now = server_ms + Math.floor(this.deps.clock.elapsed() - receivedAt);
    this.lastSeq = Math.max(this.lastSeq + 1, now);
    return this.lastSeq;
  }

  private freshAnchor(): Promise<Anchor> {
    const { clock } = this.deps;
    if (this.anchor && clock.elapsed() - this.anchor.askedAt < sampling.reuseMs) return Promise.resolve(this.anchor);
    this.asking ??= this.ask().finally(() => (this.asking = null));
    return this.asking;
  }

  private async ask(): Promise<Anchor> {
    const { api, clock } = this.deps;
    const askedAt = clock.elapsed();
    const answer = await api.getLocationClock();
    this.anchor = { ...answer, askedAt, receivedAt: clock.elapsed() };
    return this.anchor;
  }
}
