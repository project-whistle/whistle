import * as Crypto from 'expo-crypto';
import { secureStore } from './adapters/secureStore';
import { slowHash } from './adapters/slowHash';
import { shareSheet } from './adapters/shareSheet';
import { whistleSound } from './adapters/whistleSound';
import type { SirenAdapter } from './adapters/types';
import type { Transport } from './api/transport';
import { buildServices, forgetPhone } from './core/buildServices';
import { systemClock } from './core/clock';
import type { DevBackend } from './dev/DevBackend';
import { devTools } from './devTools';
import { simulatedContacts } from './mock/contacts';
import { MockBackend } from './mock/MockBackend';
import { MockRecordings } from './mock/MockRecordings';
import type { World } from './mock/scenarios';
import { SimulatedPhone } from './mock/SimulatedPhone';

export const store = secureStore;
export const world: World = { scenario: 'responders', source: 'app' };

const newId = () => Crypto.randomUUID();
const recordings = new MockRecordings(systemClock, store);

type Backend = { transport: Transport; backend: DevBackend };
const mock = new MockBackend(systemClock, store, world, newId);
const inApp: Backend = { transport: mock, backend: mock };
const onComputer: Backend | undefined = devTools?.createLocalBackend(newId);

/** Silent on purpose. Only a whistle blown by hand can be heard. */
const siren: SirenAdapter = { start: () => undefined, stop: () => undefined };

const current = () => (world.source === 'computer' && onComputer) || inApp;
export const backend = () => current().backend;

export function createServices() {
  const { transport } = current();
  const clock = devTools ? devTools.withWorldClock(systemClock, world) : systemClock;
  return buildServices({
    transport: devTools ? devTools.withFaults(transport, clock, world) : transport,
    phone: new SimulatedPhone(clock, () => world.scenario !== 'no_location'),
    clock,
    store,
    siren,
    whistle: whistleSound,
    contacts: simulatedContacts,
    share: shareSheet,
    recordings,
    slowHash,
    newId,
  });
}

export const forgetEverything = async () => {
  await Promise.all([forgetPhone(store, recordings), backend().reset().catch(() => undefined)]);
};
