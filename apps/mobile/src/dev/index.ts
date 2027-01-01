import type { Transport } from '../api/transport';
import type { Clock } from '../core/clock';
import type { KeyValueStore } from '../adapters/types';
import type { Locale } from '../i18n';
import { faults, scenarios, type World } from '../mock/scenarios';
import { FaultTransport } from './FaultTransport';

export { DevPanel } from './DevPanel';
export { createLocalBackend } from './localBackend';

export const withFaults = (inner: Transport, clock: Clock, world: World): Transport =>
  new FaultTransport(inner, clock, world);

/** In one scenario the time of day on the phone is a day off. Nothing may depend on it. */
export const withWorldClock = (clock: Clock, world: World): Clock => ({
  ...clock,
  now: () => clock.now() + (world.scenario === 'wrong_clock' ? 24 * 3600_000 : 0),
});

const KEY = 'dev_world';

export async function restoreWorld(store: KeyValueStore, world: World) {
  const saved = await store.get(KEY).catch(() => null);
  if (!saved) return;
  const { scenario, source } = JSON.parse(saved) as Partial<World>;
  world.scenario = [...scenarios, ...faults].find((name) => name === scenario) ?? world.scenario;
  world.source = source === 'computer' ? 'computer' : 'app';
}

export const saveWorld = (store: KeyValueStore, world: World) => store.set(KEY, JSON.stringify(world));

/** Shown next to "simulation", so that no screenshot can be mistaken for the normal case. */
export function worldLabel(world: World, locale: Locale): string {
  const zh = locale === 'zh';
  return [
    world.source === 'computer' && (zh ? '本机后台' : 'local backend'),
    faults.some((name) => name === world.scenario) && (zh ? '注入故障' : 'injected fault'),
  ]
    .filter(Boolean)
    .map((part) => ` · ${part}`)
    .join('');
}
