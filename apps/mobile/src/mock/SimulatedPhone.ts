import type { LocationAdapter, NavigationAdapter } from '../adapters/types';
import type { Clock } from '../core/clock';
import type { ExactLocation, Point } from '../domain/types';

const HOME: Point = { lat: 0, lng: 0 };
/** Fast forward: about half a mile in a minute. */
const DEGREES_PER_SECOND = 0.00012;

/** An invented position in the ocean that walks when it is led somewhere. The real one is never read. */
export class SimulatedPhone implements LocationAdapter, NavigationAdapter {
  private from = HOME;
  private to: Point | null = null;
  private since = 0;

  constructor(
    private readonly clock: Clock,
    private readonly located: () => boolean = () => true,
  ) {}

  current = async (): Promise<ExactLocation | null> =>
    this.located()
      ? { ...this.position(), accuracy_m: 15, captured_at: new Date(this.clock.now()).toISOString() }
      : null;

  lead(to: Point): void {
    if (this.to && this.to.lat === to.lat && this.to.lng === to.lng) return;
    this.from = this.position();
    this.to = to;
    this.since = this.clock.now();
  }

  stop(): void {
    this.from = HOME;
    this.to = null;
  }

  private position(): Point {
    if (!this.to) return this.from;
    const [dLat, dLng] = [this.to.lat - this.from.lat, this.to.lng - this.from.lng];
    const length = Math.hypot(dLat, dLng);
    const walked = ((this.clock.now() - this.since) / 1000) * DEGREES_PER_SECOND;
    const share = length === 0 ? 1 : Math.min(1, walked / length);
    return { lat: this.from.lat + dLat * share, lng: this.from.lng + dLng * share };
  }
}
