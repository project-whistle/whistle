import type { Fix, LocationAdapter } from '../adapters/types';
import { wait, type Clock } from './clock';

/** An older position may be somewhere else entirely. */
export const FRESH_MS = 60_000;
const WAIT_MS = 2_000;

/** null unless the position is known to be measured after `since`. Never keeps anyone waiting long. */
export async function freshFix(
  { location, clock }: { location: LocationAdapter; clock: Clock },
  since = clock.elapsed() - FRESH_MS,
): Promise<(Fix & { takenAt: number }) | null> {
  const fix = await Promise.race([location.current().catch(() => null), wait(clock, WAIT_MS).then(() => null)]);
  if (!fix || fix.takenAt === null) return null;
  const { takenAt } = fix;
  // Written so that NaN fails too.
  const plausible =
    Math.abs(fix.lat) <= 90 && Math.abs(fix.lng) <= 180 && fix.accuracy_m >= 0.001 && fix.accuracy_m <= 10_000;
  return plausible && takenAt >= since && takenAt <= clock.elapsed() ? { ...fix, takenAt } : null;
}
