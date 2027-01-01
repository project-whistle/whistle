import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { request as httpRequest } from 'node:http';
import { createHttpTransport } from '../../src/api/httpTransport';
import { TransportError, type HttpRequest, type HttpResponse, type Transport } from '../../src/api/transport';
import { createWhistleApi } from '../../src/api/WhistleApi';
import { buildServices } from '../../src/core/buildServices';
import { systemClock } from '../../src/core/clock';
import { mapSquare } from '../../src/core/geo';
import type { Level, LocationSample, Mode, Point } from '../../src/domain/types';
import { MockRecordings } from '../../src/mock/MockRecordings';
import { SimulatedPhone } from '../../src/mock/SimulatedPhone';
import { MemoryStore, slowHash } from '../fakes';

/** Not the port that developers use, so both can run at the same time. */
const PORT = 8796;
const cwd = process.env.WHISTLE_SERVER_DIR ?? '';
/** What the mock backend gives every synthetic account. */
export const PIN = '123456';
export const newId = () => randomUUID();
export const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** The smallest fetch that does the job. The test setup replaces the built-in one. */
const fetch = ((url: string, init: RequestInit = {}) =>
  new Promise((done, failed) => {
    const headers = { ...(init.headers as Record<string, string>) };
    if (init.body) headers['Content-Length'] = String(Buffer.byteLength(init.body as string));
    const sent = httpRequest(url, { method: init.method, headers }, (reply) => {
      let text = '';
      reply.setEncoding('utf8').on('data', (part) => (text += part));
      reply.on('end', () =>
        done({
          status: reply.statusCode,
          text: async () => text,
          headers: { get: (name: string) => reply.headers[name.toLowerCase()] ?? null },
        }),
      );
    });
    sent.on('error', failed);
    init.signal?.addEventListener('abort', () => sent.destroy(new Error('aborted')));
    sent.end(init.body as string | undefined);
  })) as unknown as typeof globalThis.fetch;

let server: ChildProcess | null = null;

export async function startBackend() {
  if (!cwd) throw new Error('Set WHISTLE_SERVER_DIR to the server folder');
  server = spawn(process.execPath, ['src/server.mjs'], {
    cwd,
    env: { ...process.env, WHISTLE_MODE: 'mock', PORT: String(PORT), WHISTLE_MOCK_DB_DIR: '' },
    stdio: 'ignore',
  });
  for (let i = 0; i < 100; i++) {
    await sleep(100);
    const up = await fetch(`http://127.0.0.1:${PORT}/v1/health`).then((r) => r.status === 200, () => false);
    if (up) return;
  }
  throw new Error('The backend did not start');
}

export async function stopBackend() {
  const stopped = new Promise((done) => server?.once('exit', done));
  server?.kill('SIGINT');
  await stopped;
}

const issue = (person: number) =>
  execFileSync(process.execPath, ['src/token.mjs', String(person)], { cwd }).toString().trim();

/** What goes wrong between the app and the backend. The backend itself always works. */
export type Fault = 'reply_lost' | 'request_lost' | 'unavailable';

/** One synthetic account, seen through the app's own code. */
export function person(number: number, token = issue(number)) {
  const requests: HttpRequest[] = [];
  const session = { token };
  let faults: { on: (request: HttpRequest) => boolean; fault: Fault }[] = [];
  const http = createHttpTransport({
    baseUrl: `http://127.0.0.1:${PORT}/v1`,
    token: async () => session.token,
    fetch,
  });
  const transport: Transport = {
    async send(request): Promise<HttpResponse> {
      requests.push(request);
      const next = faults.find(({ on }) => on(request));
      if (!next) return http.send(request);
      faults = faults.filter((other) => other !== next);
      if (next.fault === 'unavailable') {
        return { status: 503, body: { error: { code: 'TEMPORARILY_UNAVAILABLE', retryable: true } } };
      }
      if (next.fault === 'reply_lost') await http.send(request);
      throw new TransportError('timeout');
    },
  };
  const api = createWhistleApi(transport);
  /** A position that was measured right now. */
  const at = async (place: Point, age_ms = 0): Promise<LocationSample> => {
    const { time_anchor } = await api.getLocationClock();
    return { ...place, accuracy_m: 15, age_ms, time_anchor };
  };
  return {
    api,
    requests,
    session,
    /** Each fault happens once, in this order. */
    breakNext(on: (request: HttpRequest) => boolean, ...kinds: Fault[]) {
      faults.push(...kinds.map((fault) => ({ on, fault })));
    },
    at,
    async standAt(place: Point) {
      const id = newId();
      await api.registerDevice(id, newId());
      await api.enterSquare(id, mapSquare(place), newId());
    },
    /** Asks for help the way the app does, with the saved settings. */
    async call(level: Level, place: Point | LocationSample | null, key = newId()) {
      const { mode, friend_radius_mi, silent } = await api.getSettings();
      const location = place && ('time_anchor' in place ? place : await at(place));
      return api.createEvent(
        { level, mode, friend_radius_mi, silent, device_created_at: new Date().toISOString(), location },
        key,
      );
    },
    async use(mode: Mode) {
      const { version } = await api.getSettings();
      return api.changeSettings(version, { mode }, newId());
    },
    /** The whole app without its screens, on a phone whose time of day may be wrong. */
    launch(wrongBy = () => 0, located = () => true) {
      const store = new MemoryStore();
      const clock = { ...systemClock, now: () => systemClock.now() + wrongBy() };
      const services = buildServices({
        transport,
        clock,
        store,
        phone: new SimulatedPhone(clock, located),
        siren: { start: () => undefined, stop: () => undefined },
        whistle: { play: async () => ({ volume: 1, headphones: false }), stop: async () => undefined, onStopped: () => () => undefined },
        contacts: [],
        share: async () => false,
        recordings: new MockRecordings(clock, store),
        slowHash,
        newId,
      });
      services.start();
      return services;
    },
  };
}

export async function until<T>(read: () => T | Promise<T>, right: (value: T) => boolean, ms = 20_000): Promise<T> {
  const end = Date.now() + ms;
  for (;;) {
    const value = await read();
    if (right(value)) return value;
    if (Date.now() > end) throw new Error(`Gave up waiting. Last seen: ${JSON.stringify(value)}`);
    await sleep(150);
  }
}
