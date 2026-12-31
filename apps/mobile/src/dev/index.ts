import type { Transport } from '../api/transport';
import type { Clock } from '../core/clock';
import type { KeyValueStore } from '../adapters/types';
import { scenarios, type World } from '../mock/scenarios';
import { FaultTransport } from './FaultTransport';

export { DevPanel } from './DevPanel';

export const withFaults = (inner: Transport, clock: Clock, world: World): Transport =>
  new FaultTransport(inner, clock, world);

const KEY = 'dev_scenario';

export async function restoreScenario(store: KeyValueStore, world: World) {
  const saved = await store.get(KEY).catch(() => null);
  world.scenario = scenarios.find((name) => name === saved) ?? world.scenario;
}

export const saveScenario = (store: KeyValueStore, world: World) => store.set(KEY, world.scenario);
