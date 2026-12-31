import * as Crypto from 'expo-crypto';
import { secureStore } from './adapters/secureStore';
import type { LocationAdapter, SirenAdapter } from './adapters/types';
import type { Transport } from './api/transport';
import { createWhistleApi } from './api/WhistleApi';
import { systemClock } from './core/clock';
import { HelpController } from './core/HelpController';
import { MockBackend } from './mock/MockBackend';
import type { World } from './mock/scenarios';
import { devTools } from './devTools';

export const store = secureStore;
export const world: World = { scenario: 'responders' };

const newId = () => Crypto.randomUUID();

export const backend = new MockBackend(systemClock, store, world, newId);

/** An invented position in the ocean. The real one is never requested. */
const location: LocationAdapter = {
  current: async () =>
    world.scenario === 'no_location'
      ? null
      : { lat: 0, lng: 0, accuracy_m: 15, captured_at: new Date().toISOString() },
};

/** Silent on purpose. */
const siren: SirenAdapter = { start: () => undefined, stop: () => undefined };

const transport: Transport = devTools ? devTools.withFaults(backend, systemClock, world) : backend;

export const createController = () =>
  new HelpController({ api: createWhistleApi(transport), clock: systemClock, store, location, siren, newId });
