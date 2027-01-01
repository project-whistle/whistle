import * as Crypto from 'expo-crypto';
import { secureStore } from './adapters/secureStore';
import { shareSheet } from './adapters/shareSheet';
import { whistleSound } from './adapters/whistleSound';
import type { SirenAdapter } from './adapters/types';
import type { Transport } from './api/transport';
import { buildServices, forgetPhone } from './core/buildServices';
import { systemClock as clock } from './core/clock';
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
const digest = (text: string) => Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, text);
const recordings = new MockRecordings(clock, store);

type Backend = { transport: Transport; backend: DevBackend };
const mock = new MockBackend(clock, store, world, newId);
const inApp: Backend = { transport: mock, backend: mock };
const onComputer: Backend | undefined = devTools?.createLocalBackend(newId);

/** Silent on purpose. Only a whistle blown by hand can be heard. */
const siren: SirenAdapter = { start: () => undefined, stop: () => undefined };

const current = () => (world.source === 'computer' && onComputer) || inApp;
export const backend = () => current().backend;

export function createServices() {
  const { transport } = current();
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
    digest,
    newId,
  });
}

export const forgetEverything = async () => {
  await Promise.all([forgetPhone(store, recordings), backend().reset().catch(() => undefined)]);
};
