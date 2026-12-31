import type { KeyValueStore } from '../adapters/types';
import type { HttpRequest, HttpResponse, Transport } from '../api/transport';
import { wait, type Clock } from '../core/clock';
import type { Approach, CreateEvent, Level, Mode, PinChange } from '../domain/types';
import type { World } from './scenarios';

type StoredEvent = {
  id: string;
  key: string;
  level: Level;
  mode: Mode;
  startedAt: number;
  located: boolean;
};

type Data = { pin: string | null; event: StoredEvent | null };

const STORE_KEY = 'mock_backend';
const LATENCY_MS = 350;

/** People who tap "I might go" in the `responders` scenario, by seconds since the start. */
const arrivals: ({ afterS: number } & Approach)[] = [
  { afterS: 6, from: 'N', distance_mi: 0.4, count: 1 },
  { afterS: 14, from: 'N', distance_mi: 0.3, count: 2 },
  { afterS: 24, from: 'E', distance_mi: 0.2, count: 1 },
];

/**
 * A stand-in for the backend that lives inside the app, with invented people only.
 *
 * It remembers its event across restarts, like a real server would, so that reopening the
 * app can be tried out. It keeps no coordinates. The PIN it stores is a test value that
 * the app itself never keeps.
 */
export class MockBackend implements Transport {
  private data: Data = { pin: null, event: null };
  private loaded: Promise<void> | null = null;
  private wrongPins: number[] = [];

  constructor(
    private readonly clock: Clock,
    private readonly store: KeyValueStore,
    private readonly world: World,
    private readonly newId: () => string,
  ) {}

  /** For the developer panel: what is really going on. */
  async truth(): Promise<{ running: boolean; responders: number }> {
    await this.load();
    const { event } = this.data;
    return { running: event !== null, responders: event ? this.progress(event).responders : 0 };
  }

  async reset(): Promise<void> {
    this.data = { pin: null, event: null };
    this.loaded = Promise.resolve();
    this.wrongPins = [];
    await this.store.remove(STORE_KEY);
  }

  async send(request: HttpRequest): Promise<HttpResponse> {
    await this.load();
    await wait(this.clock, LATENCY_MS);
    const { method, path } = request;
    const { event } = this.data;
    if (method !== 'GET' && !request.idempotencyKey) return fail(400, 'INVALID_INPUT');

    if (method === 'GET' && path === '/me') {
      return ok({ settings: { mode: this.mode(), friend_radius_mi: 5, silent: false } });
    }
    if (method === 'PUT' && path === '/me/disarm') return this.setPin(request.body as PinChange);
    if (method === 'GET' && path === '/events/active') return ok(event && this.view(event));
    if (method === 'POST' && path === '/events') {
      return this.create(request.body as CreateEvent, request.idempotencyKey!);
    }

    const [, id, action] = /^\/events\/([^/]+)(?:\/(\w+))?$/.exec(path) ?? [];
    if (!event || id !== event.id) return fail(404, 'NOT_FOUND');
    if (method === 'GET' && !action) return ok(this.view(event));
    if (method === 'PUT' && action === 'location') return ok({ accepted_seq: 1 });
    if (method === 'POST' && action === 'disarm') return this.disarm((request.body as { pin: string }).pin);
    return fail(404, 'NOT_FOUND');
  }

  private mode(): Mode {
    return this.world.scenario === 'no_friends' ? 'A' : 'B';
  }

  private async create(input: CreateEvent, key: string): Promise<HttpResponse> {
    const running = this.data.event;
    if (running) return running.key === key ? ok(this.view(running)) : fail(409, 'ACTIVE_EVENT_EXISTS');
    if (this.clock.now() - Date.parse(input.device_created_at) > 120_000) return fail(409, 'STALE_REQUEST');
    const event: StoredEvent = {
      id: this.newId(),
      key,
      level: input.level,
      mode: this.mode(),
      startedAt: this.clock.now(),
      located: input.location !== null,
    };
    this.data.event = event;
    await this.save();
    return ok(this.view(event), 201);
  }

  private async setPin(change: PinChange): Promise<HttpResponse> {
    if (this.data.event) return fail(409, 'REVISION_CONFLICT');
    if (!/^\d{6}$/.test(change.pin)) return fail(400, 'INVALID_INPUT');
    if (this.data.pin) {
      const refused = this.checkAttempt(change.current_pin === this.data.pin);
      if (refused) return refused;
    }
    this.data.pin = change.pin;
    await this.save();
    return ok({ has_disarm: true, has_decoy: false });
  }

  private async disarm(pin: string): Promise<HttpResponse> {
    const refused = this.checkAttempt(pin === this.data.pin);
    if (refused) return refused;
    this.data.event = null;
    await this.save();
    return ok({ accepted: true });
  }

  private checkAttempt(correct: boolean): HttpResponse | null {
    const now = this.clock.now();
    this.wrongPins = this.wrongPins.filter((time) => now - time < 60_000);
    if (this.wrongPins.length >= 5) return { ...fail(429, 'RATE_LIMITED'), retryAfterS: 60 };
    if (correct) {
      this.wrongPins = [];
      return null;
    }
    this.wrongPins.push(now);
    return fail(403, 'ACTION_DENIED');
  }

  private progress(event: StoredEvent) {
    const seconds = (this.clock.now() - event.startedAt) / 1000;
    const reachable = event.located && event.mode !== 'A';
    const here = reachable && this.world.scenario !== 'nobody' ? arrivals.filter((a) => a.afterS <= seconds) : [];
    const steps = reachable ? Math.min(9, Math.floor(seconds / 10)) : 0;
    return {
      reachable,
      radius: reachable ? 0.5 + steps * 0.5 : null,
      responders: here.reduce((sum, a) => sum + a.count, 0),
      here,
      sent: reachable && seconds >= 2,
      revision: 1 + steps + here.length + (reachable && seconds >= 2 ? 1 : 0),
    };
  }

  private view(event: StoredEvent) {
    const now = this.progress(event);
    return {
      id: event.id,
      level: event.level,
      status: 'active',
      started_at: new Date(event.startedAt).toISOString(),
      ended_at: null,
      revision: now.revision,
      radius_mi: now.radius,
      responder_count: now.responders,
      viewer: 'owner',
      location_status: event.located ? 'fresh' : 'unavailable',
      notification_state: !now.reachable ? 'unconfirmed' : now.sent ? 'accepted' : 'queued',
      upload_state: 'none',
      // Merged by direction, keeping the nearest distance.
      approach: now.here.reduce<Approach[]>((groups, { from, distance_mi, count }) => {
        const same = groups.find((group) => group.from === from);
        if (!same) return [...groups, { from, distance_mi, count }];
        same.count += count;
        same.distance_mi = Math.min(same.distance_mi, distance_mi);
        return groups;
      }, []),
    };
  }

  private load(): Promise<void> {
    this.loaded ??= this.store.get(STORE_KEY).then((saved) => {
      if (saved) this.data = JSON.parse(saved) as Data;
    });
    return this.loaded;
  }

  private save = () => this.store.set(STORE_KEY, JSON.stringify(this.data));
}

const ok = (data: unknown, status = 200): HttpResponse => ({ status, body: { data } });
const fail = (status: number, code: string): HttpResponse => ({
  status,
  body: { error: { code, retryable: status === 429 || status === 503 }, trace_id: 'mock' },
});
