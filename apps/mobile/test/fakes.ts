import type { KeyValueStore } from '../src/adapters/types';
import type { HttpRequest, HttpResponse, Transport } from '../src/api/transport';
import { createWhistleApi } from '../src/api/WhistleApi';
import type { Clock } from '../src/core/clock';
import { AlertsController } from '../src/core/AlertsController';
import { FriendsController } from '../src/core/FriendsController';
import { HelpController } from '../src/core/HelpController';
import { SettingsKeeper } from '../src/core/SettingsKeeper';
import { FaultTransport } from '../src/dev/FaultTransport';
import { MockBackend } from '../src/mock/MockBackend';
import { MockRecordings } from '../src/mock/MockRecordings';
import { SimulatedPhone } from '../src/mock/SimulatedPhone';
import type { World } from '../src/mock/scenarios';

const flush = async () => {
  for (let i = 0; i < 30; i++) await Promise.resolve();
};

/** Time only moves when a test says so. */
export class FakeClock implements Clock {
  private time = Date.parse('2026-01-01T00:00:00Z');
  private timers: { due: number; run: () => void }[] = [];

  now = () => this.time;

  after = (ms: number, run: () => void) => {
    const timer = { due: this.time + ms, run };
    this.timers.push(timer);
    return () => {
      this.timers = this.timers.filter((other) => other !== timer);
    };
  };

  async advance(ms: number) {
    const end = this.time + ms;
    await flush();
    for (;;) {
      const next = this.timers.filter((t) => t.due <= end).sort((a, b) => a.due - b.due)[0];
      if (!next) break;
      this.timers = this.timers.filter((t) => t !== next);
      this.time = Math.max(this.time, next.due);
      next.run();
      await flush();
    }
    this.time = end;
    await flush();
  }

  /** The phone slept: time passed, but no timer ran. */
  sleep(ms: number) {
    this.time += ms;
  }
}

export class MemoryStore implements KeyValueStore {
  readonly values = new Map<string, string>();
  get = async (key: string) => this.values.get(key) ?? null;
  set = async (key: string, value: string) => void this.values.set(key, value);
  remove = async (key: string) => void this.values.delete(key);
}

export const PIN = '135790';

/** A phone with a mock backend. `relaunch` keeps storage and the backend, like a real restart. */
export async function phone(world: World = { scenario: 'responders' }) {
  const clock = new FakeClock();
  const store = new MemoryStore();
  let ids = 0;
  const newId = () => `id-${++ids}`;
  const backend = new MockBackend(clock, store, world, newId);
  const requests: HttpRequest[] = [];
  const faults = new FaultTransport(backend, clock, world);
  const transport: Transport = {
    send(request): Promise<HttpResponse> {
      requests.push(request);
      return faults.send(request);
    },
  };
  const siren = { start: jest.fn(), stop: jest.fn() };
  const recordings = new MockRecordings(clock, store, backend);
  const launch = () => {
    const api = createWhistleApi(transport);
    const location = new SimulatedPhone(clock, () => world.scenario !== 'no_location');
    const settings = new SettingsKeeper({ api, clock, store, newId });
    const help = new HelpController({ api, settings, clock, siren, newId, location });
    const alerts = new AlertsController({ api, clock, location, navigation: location, newId });
    help.start();
    alerts.start();
    return { api, settings, recordings, help, alerts, friends: new FriendsController({ api, clock, newId }) };
  };
  const first = launch();

  const device = {
    clock,
    store,
    world,
    backend,
    requests,
    siren,
    services: first,
    help: first.help,
    async relaunch() {
      device.help.dispose();
      device.services.alerts.dispose();
      device.services = launch();
      device.help = device.services.help;
      await clock.advance(1_000);
    },
    creates: () => requests.filter((r) => r.method === 'POST' && r.path === '/events'),
    /** Lets time pass until this is done. */
    async settle<T>(work: Promise<T>): Promise<T> {
      await clock.advance(5_000);
      return work;
    },
    async callForHelp() {
      device.help.press('need_help');
      await clock.advance(5_000);
    },
    async enterPin(pin: string) {
      device.help.openDisarm();
      void device.help.submitPin(pin);
      await clock.advance(1_000);
    },
  };

  const set = device.help.savePin(PIN);
  await clock.advance(1_000);
  if ((await set) !== null && world.scenario !== 'offline') throw new Error('PIN setup failed');
  requests.length = 0;
  return device;
}
