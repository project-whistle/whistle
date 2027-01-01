// Runs the mock backend from `server/` on this computer and plays the other people in it.
//
//   npm run backend -- <path to the server folder>
//
// Everything here is synthetic and listens on 127.0.0.1 only. The other people act through the
// normal API with test tokens that the backend itself hands out. No signing key is used here.
import { execFile, spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { resolve } from 'node:path';
import { promisify } from 'node:util';

const API_PORT = 8786;
const HELPER_PORT = 8787;
const API = `http://127.0.0.1:${API_PORT}/v1`;
const TEST_PIN = '123456'; // What the mock backend gives every synthetic account.

const APP = 1;
const FRIEND = 2;
const NEIGHBORS = [3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const CALLERS = [13, 14, 15, 16];
const RESPONDERS = [FRIEND, 3, 4, 5, 6];
const DIRECTIONS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

const folder = process.argv[2] ?? process.env.WHISTLE_SERVER_DIR;
if (!folder || !existsSync(resolve(folder, 'src/server.mjs'))) {
  console.error('Usage: npm run backend -- <path to the server folder>');
  process.exit(1);
}
const cwd = resolve(folder);
const run = promisify(execFile);
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

const tokens = new Map();
async function token(person) {
  const known = tokens.get(person);
  if (known && Date.now() - known.at < 50 * 60_000) return known.value;
  const { stdout } = await run(process.execPath, ['src/token.mjs', String(person)], { cwd });
  tokens.set(person, { value: stdout.trim(), at: Date.now() });
  return stdout.trim();
}

async function api(person, method, path, body) {
  const response = await fetch(API + path, {
    method,
    headers: {
      Authorization: `Bearer ${await token(person)}`,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(method === 'GET' ? {} : { 'Idempotency-Key': randomUUID() }),
    },
    body: body && JSON.stringify(body),
  });
  const answer = await response.json();
  if (!response.ok) throw new Error(`${method} ${path}: ${answer.error?.code}`);
  return answer.data;
}

// The simulated phone in the app stands at 0, 0, in the ocean. These people stand around it.
const square = (lat, lng) => `g:${Math.floor((lat + 90) / 0.004)}:${Math.floor((lng + 180) / 0.004)}`;
const near = (person) => {
  const angle = (person * Math.PI) / 4;
  return square(0.005 * Math.cos(angle), 0.005 * Math.sin(angle));
};

let backend = null;
let phones = new Map();
let answers = new Map();

async function startBackend() {
  backend = spawn(process.execPath, ['src/server.mjs'], {
    cwd,
    env: { ...process.env, WHISTLE_MODE: 'mock', PORT: String(API_PORT), WHISTLE_MOCK_DB_DIR: '' },
    stdio: ['ignore', 'ignore', 'inherit'],
  });
  const { exitCode } = backend;
  for (let i = 0; i < 100; i++) {
    await sleep(100);
    if (backend.exitCode !== exitCode) throw new Error('The backend stopped. Is the port in use?');
    const health = await fetch(`${API}/health`).then((r) => r.json(), () => null);
    if (health?.data?.environment !== 'mock') continue;
    if (health.data.api_version !== '0.2') {
      console.warn(`This backend speaks contract ${health.data.api_version}. Positions need 0.2, so nobody is told about calls.`);
    }
    return;
  }
  throw new Error('The backend did not start');
}

async function stopBackend() {
  if (!backend || backend.exitCode !== null) return;
  const stopped = new Promise((done) => backend.once('exit', done));
  backend.kill('SIGINT');
  await Promise.race([stopped, sleep(3_000)]);
  if (backend.exitCode === null) backend.kill('SIGKILL');
}

async function populate() {
  phones = new Map();
  answers = new Map();
  for (const person of [FRIEND, ...NEIGHBORS]) {
    const id = randomUUID();
    await api(person, 'PUT', `/me/devices/${id}`, {
      platform: 'mock',
      push_token: `mock-${id}`,
      alerts_enabled: true,
    });
    phones.set(person, id);
  }
  await beHere();
}

const beHere = () =>
  Promise.all(
    [...phones].map(([person, id]) =>
      api(person, 'PUT', '/me/presence', { device_id: id, cell_id: near(person) }),
    ),
  );

/** Some of the people answer whatever call reaches them, one after the other, and come closer. */
async function answerCalls() {
  for (const [index, person] of RESPONDERS.entries()) {
    const { items } = await api(person, 'GET', '/alerts');
    for (const alert of items) {
      const key = `${person}:${alert.id}`;
      const now = Date.now();
      const answer = answers.get(key) ?? { from: now + 4_000 + index * 4_000, reportedAt: 0 };
      answers.set(key, answer);
      if (now < answer.from) continue;
      if (!alert.responded) await api(person, 'POST', `/events/${alert.id}/responses`, { action: 'might_go' });
      if (now - answer.reportedAt < 8_000) continue;
      answer.reportedAt = now;
      await api(person, 'PUT', `/events/${alert.id}/approach`, {
        from: DIRECTIONS[person % DIRECTIONS.length],
        distance_mi: Math.max(0.1, 0.6 - (now - answer.from) / 100_000),
      });
    }
  }
}

/** A position measured right now. null when the backend does not tell the time. */
async function sample(person) {
  const clock = await api(person, 'GET', '/location-clock').catch(() => null);
  if (!clock) return null;
  return { lat: 0.0042, lng: 0.0045, accuracy_m: 15, age_ms: 0, time_anchor: clock.time_anchor };
}
const running = async (person) => api(person, 'GET', '/events/active');

async function keepCallersLocated() {
  for (const person of [FRIEND, ...CALLERS]) {
    const event = await running(person);
    if (!event) continue;
    const location = await sample(person);
    if (!location) continue;
    const path = `/events/${event.id}/location`;
    const { accepted_seq } = await api(person, 'GET', path);
    await api(person, 'PUT', path, { seq: accepted_seq + 1, location });
  }
}

async function makeFriends(code) {
  await api(FRIEND, 'POST', '/friends/requests', { invite_code: code });
}

const actions = {
  '/token': async () => ({ token: await token(APP) }),
  '/truth': async () => {
    const event = await running(APP);
    const alerts = await api(APP, 'GET', '/alerts');
    return { running: event !== null, responders: event?.responder_count ?? 0, alerts: alerts.items.length };
  },
  /** Someone nearby, or the friend, calls for help. */
  '/call': async ({ level, friend }) => {
    let caller = friend ? FRIEND : null;
    for (const person of friend ? [] : CALLERS) {
      if (!(await running(person))) {
        caller = person;
        break;
      }
    }
    if (caller === null) throw new Error('Everyone is calling already');
    const { settings } = await api(caller, 'GET', '/me');
    if (friend && settings.mode !== 'AB') {
      Object.assign(
        settings,
        await api(caller, 'PATCH', '/me/settings', { expected_version: settings.version, mode: 'AB' }),
      );
    }
    const { id } = await api(caller, 'POST', '/events', {
      level,
      mode: settings.mode,
      friend_radius_mi: settings.friend_radius_mi,
      silent: settings.silent,
      device_created_at: new Date().toISOString(),
      location: await sample(caller),
    });
    return { id };
  },
  '/end-calls': async () => {
    for (const person of [FRIEND, ...CALLERS]) {
      const event = await running(person);
      if (event) await api(person, 'POST', `/events/${event.id}/disarm`, { pin: TEST_PIN });
    }
    return {};
  },
  /** The friend uses a code that was made in the app. */
  '/use-invite': async ({ code }) => {
    await makeFriends(code);
    return {};
  },
  '/reset': async () => {
    resetting = true;
    await idle;
    await stopBackend();
    await startBackend();
    await populate();
    resetting = false;
    return {};
  },
};

const helper = createServer(async (request, response) => {
  const reply = (status, body) => {
    response.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    response.end(JSON.stringify(body));
  };
  // Only the app talks to this. A web page would send an Origin or another Host.
  const local = request.headers.host === `127.0.0.1:${HELPER_PORT}` && !request.headers.origin;
  const action = actions[request.url];
  if (!local || request.method !== 'POST' || !action) return reply(404, {});
  try {
    let text = '';
    for await (const chunk of request) {
      text += chunk;
      if (text.length > 4096) return reply(413, {});
    }
    reply(200, await action(JSON.parse(text || '{}')));
  } catch (error) {
    console.warn(error.message);
    reply(409, {});
  }
});

let resetting = false;
let busy = false;
let idle = Promise.resolve();
let ticks = 0;
function tick() {
  if (busy || resetting) return;
  busy = true;
  idle = (async () => {
    ticks++;
    if (ticks % 12 === 0) await beHere();
    if (ticks % 7 === 0) await keepCallersLocated();
    await answerCalls();
  })()
    .catch((error) => console.warn(error.message))
    .finally(() => (busy = false));
}

async function stop() {
  clearInterval(timer);
  helper.close();
  await stopBackend();
  process.exit(0);
}
process.on('SIGINT', stop);
process.on('SIGTERM', stop);

let timer;
try {
  await startBackend();
  await populate();
  await new Promise((done, failed) => helper.once('error', failed).listen(HELPER_PORT, '127.0.0.1', done));
} catch (error) {
  console.error(error.message);
  await stopBackend();
  process.exit(1);
}
timer = setInterval(tick, 2_000);
console.log('Ready. In the app, open the developer panel and choose the backend on this computer.');
