import * as Crypto from 'expo-crypto';
import { secureStore } from './adapters/secureStore';
import type { SirenAdapter } from './adapters/types';
import type { Transport } from './api/transport';
import { createWhistleApi } from './api/WhistleApi';
import { AlertsController } from './core/AlertsController';
import { systemClock as clock } from './core/clock';
import { FriendsController } from './core/FriendsController';
import { HelpController } from './core/HelpController';
import { SettingsKeeper } from './core/SettingsKeeper';
import { devTools } from './devTools';
import { MockBackend } from './mock/MockBackend';
import { MockRecordings } from './mock/MockRecordings';
import type { World } from './mock/scenarios';
import { SimulatedPhone } from './mock/SimulatedPhone';

export const store = secureStore;
export const world: World = { scenario: 'responders' };

const newId = () => Crypto.randomUUID();

export const backend = new MockBackend(clock, store, world, newId);
export const recordings = new MockRecordings(clock, store, backend);

/** Silent on purpose. */
const siren: SirenAdapter = { start: () => undefined, stop: () => undefined };

const transport: Transport = devTools ? devTools.withFaults(backend, clock, world) : backend;

/** Everything that lives from one app start to the next. */
export function createServices() {
  const api = createWhistleApi(transport);
  const phone = new SimulatedPhone(clock, () => world.scenario !== 'no_location');
  const settings = new SettingsKeeper({ api, clock, store, newId });
  return {
    api,
    settings,
    recordings,
    help: new HelpController({ api, settings, clock, location: phone, siren, newId }),
    alerts: new AlertsController({ api, clock, location: phone, navigation: phone, newId }),
    friends: new FriendsController({ api, clock, newId }),
  };
}

export type Services = ReturnType<typeof createServices>;

export async function forgetEverything(): Promise<void> {
  await Promise.all([backend.reset(), recordings.reset(), SettingsKeeper.forget(store)]);
}
