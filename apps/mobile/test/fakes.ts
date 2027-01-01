import { createHash } from 'node:crypto';
import type { KeyValueStore } from '../src/adapters/types';
import type { HttpRequest, HttpResponse, Transport } from '../src/api/transport';
import type { Clock } from '../src/core/clock';
import { buildServices } from '../src/core/buildServices';
import { FaultTransport } from '../src/dev/FaultTransport';
import { MockBackend } from '../src/mock/MockBackend';
import { simulatedContacts } from '../src/mock/contacts';
import { MockRecordings } from '../src/mock/MockRecordings';
import { SimulatedPhone } from '../src/mock/SimulatedPhone';
import type { World } from '../src/mock/scenarios';

const flush = async () => {
  for (let i = 0; i < 30; i++) await Promise.resolve();
};

/** Time only moves when a test says so. */
export class FakeClock implements Clock {
  private time = Date.parse('2026-01-01T00:00:00Z');
  /** How far the phone's time of day is off. Everybody else has the right time. */
  wrongBy = 0;
  private timers: { due: number; run: () => void }[] = [];

  now = () => this.time + this.wrongBy;
  elapsed = () => this.time;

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

/** As long as the real one, but quick. */
export const slowHash = async (secret: string, salt: string) =>
  createHash('sha256').update(`${salt}:${secret}`).digest('hex');

export const PIN = '135790';

/** A phone with a mock backend. `relaunch` keeps storage and the backend, like a real restart. */
export async function phone(start: Partial<World> = {}) {
  const world: World = { scenario: 'responders', source: 'app', ...start };
  const clock = new FakeClock();
  const store = new MemoryStore();
  let ids = 0;
  const newId = () => `id-${++ids}`;
  const serverClock: Clock = { now: clock.elapsed, elapsed: clock.elapsed, after: clock.after };
  const backend = new MockBackend(serverClock, store, world, newId);
  const requests: HttpRequest[] = [];
  const faults = new FaultTransport(backend, clock, world);
  const transport: Transport = {
    send(request): Promise<HttpResponse> {
      requests.push(request);
      return faults.send(request);
    },
  };
  const siren = { start: jest.fn(), stop: jest.fn() };
  let stoppedOutside = () => {};
  const whistle = {
    play: jest.fn(async () => ({ volume: 1, headphones: false })),
    stop: jest.fn(async () => undefined),
    onStopped: (listener: () => void) => {
      stoppedOutside = listener;
      return () => undefined;
    },
    /** Someone used the lock screen, or a phone call came in. */
    stopOutside: () => stoppedOutside(),
  };
  const share = jest.fn(async (_message: string) => true);
  const recordings = new MockRecordings(clock, store);
  const launch = () => {
    const phone = new SimulatedPhone(clock, () => world.scenario !== 'no_location');
    const services = buildServices({
      transport,
      clock,
      store,
      phone,
      siren,
      whistle,
      contacts: simulatedContacts,
      share,
      recordings,
      slowHash,
      newId,
    });
    services.start();
    return services;
  };
  const first = launch();

  const device = {
    clock,
    store,
    world,
    backend,
    requests,
    siren,
    whistle,
    share,
    services: first,
    help: first.help,
    async relaunch() {
      device.services.dispose();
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
