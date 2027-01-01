import type { KeyValueStore } from '../adapters/types';
import type { HttpRequest, HttpResponse, Transport } from '../api/transport';
import { wait, type Clock } from '../core/clock';
import type { DevBackend } from '../dev/DevBackend';
import type { Approach, CreateEvent, FriendChange, Level, LocationSample, Mode, PinChange, Settings } from '../domain/types';
import { accountOf } from './contacts';
import {
  alertPosition,
  othersAfterS,
  square,
  strangers,
  testNames,
  type StoredAlert,
  type StoredFriend,
  type StoredRequest,
} from './people';
import type { World } from './scenarios';

type StoredEvent = {
  id: string;
  key: string;
  level: Level;
  mode: Mode;
  startedAt: number;
  /** When the first position came. null while there is none. */
  locatedAt: number | null;
  /** When the newest position was measured, at the earliest. */
  capturedAt: number | null;
  seq: number;
  /** The newest request that changed the position. Repeating it changes nothing. */
  lastUpdate?: string;
  /** Friends who were notified. */
  friends: number;
};

type PastEvent = Pick<StoredEvent, 'id' | 'key' | 'level' | 'startedAt'> & { endedAt: number };
type LocationUpdate = { seq: number; location: LocationSample };

type Data = {
  pin: string | null;
  event: StoredEvent | null;
  /** The last few calls that were closed. */
  past: PastEvent[];
  settings: Omit<Settings, 'has_disarm'>;
  friends: StoredFriend[];
  requests: StoredRequest[];
  invites: { code: string; at: number }[];
};

const STORE_KEY = 'mock_backend_2';
const LATENCY_MS = 350;
const ANCHOR_MS = 60_000;
/** A position older than this is not used. */
const FRESH_MS = 60_000;
const FRIEND_ARRIVES_S = 9;
/** Invented people react to an invite after this long. */
const REACTION_MS = 5_000;

const empty = (): Data => ({
  pin: null,
  event: null,
  past: [],
  settings: { mode: 'B', friend_radius_mi: 5, silent: false, receive_alerts: true, version: 1 },
  friends: [],
  requests: [],
  invites: [],
});

/**
 * A stand-in for the backend that lives inside the app, with invented people only.
 *
 * It remembers its data across restarts, like a real server would, so that reopening the app can
 * be tried out. It keeps no coordinates of this phone. The PIN it stores is a test value that the
 * app itself never keeps.
 */
export class MockBackend implements Transport, DevBackend {
  private data = empty();
  private loaded: Promise<void> | null = null;
  private wrongPins: number[] = [];
  private alerts: StoredAlert[] = [];
  private presentUntil = 0;
  /** When each time anchor was given out. */
  private anchors = new Map<string, number>();

  constructor(
    private readonly clock: Clock,
    private readonly store: KeyValueStore,
    private readonly world: World,
    private readonly newId: () => string,
  ) {}

  // For the developer panel

  async truth(): Promise<{ running: boolean; responders: number; alerts: number }> {
    await this.load();
    const { event } = this.data;
    return {
      running: event !== null,
      responders: event ? this.progress(event).responders : 0,
      alerts: this.alerts.filter((alert) => !alert.ended).length,
    };
  }

  /** Someone nearby calls for help. For a friend, a test friend is added when there is none. */
  async simulateAlert(level: Level, fromFriend: boolean): Promise<void> {
    await this.load();
    let friendId: string | null = null;
    if (fromFriend) {
      const friend = this.data.friends.find((f) => !f.blocked && f.receive_their_whistle) ?? this.addFriend();
      friendId = friend.id;
      await this.save();
    }
    this.alerts.push({
      id: this.newId(),
      level,
      startedAt: this.clock.now(),
      friendId,
      responded: false,
      ended: false,
      position: alertPosition,
    });
  }

  async endAlerts(): Promise<void> {
    this.alerts.forEach((alert) => (alert.ended = true));
  }

  async simulateFriendRequest(): Promise<void> {
    await this.load();
    this.addRequest('incoming');
    await this.save();
  }

  async reset(): Promise<void> {
    this.data = empty();
    this.loaded = Promise.resolve();
    this.wrongPins = [];
    this.alerts = [];
    this.presentUntil = 0;
    await this.store.remove(STORE_KEY);
  }

  // The API

  async send(request: HttpRequest): Promise<HttpResponse> {
    await this.load();
    await wait(this.clock, LATENCY_MS);
    const { method, idempotencyKey } = request;
    const path = request.path.replace(/\?.*$/, '');
    if (method !== 'GET' && !idempotencyKey) return fail(400, 'INVALID_INPUT');

    switch (`${method} ${path}`) {
      case 'GET /me':
        return ok({ settings: this.settingsView() });
      case 'PATCH /me/settings':
        return this.changeSettings(request.body as { expected_version: number } & Partial<Settings>);
      case 'PUT /me/disarm':
        return this.setPin(request.body as PinChange);
      case 'GET /location-clock':
        return ok(this.giveAnchor());
      case 'GET /events/active':
        return ok(this.data.event && this.view(this.data.event));
      case 'POST /events':
        return this.create(request.body as CreateEvent, idempotencyKey!);
      case 'GET /alerts':
        return ok(page(this.alerts.filter((a) => !a.ended && this.mayRead(a)).map((a) => this.alertView(a))));
      case 'PUT /me/presence':
        this.presentUntil = this.clock.now() + 60_000;
        return ok({ expires_at: new Date(this.presentUntil).toISOString() });
      case 'DELETE /me/presence':
        this.presentUntil = 0;
        return ok({ removed: true });
      case 'GET /community/nearby':
        return ok(this.nearby());
    }
    if (method === 'PUT' && path.startsWith('/me/devices/')) return ok({ alerts_enabled: true });
    if (path.startsWith('/friends')) return this.friendsApi(method, path, request.body);
    if (path.startsWith('/events/')) return this.eventApi(method, path, request.body, idempotencyKey);
    return fail(404, 'NOT_FOUND');
  }

  private async eventApi(method: string, path: string, body: unknown, key?: string): Promise<HttpResponse> {
    const [, , id, action] = path.split('/');
    const { event } = this.data;
    if (event && id === event.id) {
      if (method === 'GET' && !action) return ok(this.view(event));
      if (method === 'PUT' && action === 'location') return this.updateLocation(event, body as LocationUpdate, key!);
      if (method === 'GET' && action === 'location') return ok(this.locationState(event));
      if (method === 'POST' && action === 'disarm') return this.disarm((body as { pin: string }).pin);
      return fail(404, 'NOT_FOUND');
    }
    const past = this.data.past.find((other) => other.id === id);
    if (past) return method === 'GET' && !action ? ok(pastView(past)) : fail(409, 'EVENT_ENDED');
    const alert = this.alerts.find((other) => other.id === id);
    if (!alert || !this.mayRead(alert)) return fail(404, 'NOT_FOUND');
    if (method === 'GET' && !action) return ok(this.alertView(alert));
    if (alert.ended) return fail(409, 'EVENT_ENDED');
    if (method === 'POST' && action === 'responses') {
      const { note } = body as { note?: string };
      if (note !== undefined && (note === '' || [...note].length > 20)) return fail(400, 'INVALID_INPUT');
      alert.responded = true;
      return ok(this.alertView(alert));
    }
    if (method === 'PUT' && action === 'approach' && alert.responded) return ok({ accepted: true });
    return fail(404, 'NOT_FOUND');
  }

  private async changeSettings({ expected_version, ...change }: { expected_version: number } & Partial<Settings>) {
    const { settings } = this.data;
    if (expected_version !== settings.version) return fail(409, 'REVISION_CONFLICT');
    const radius = change.friend_radius_mi;
    if (radius !== undefined && !(radius >= 0.5 && radius <= 5)) return fail(400, 'INVALID_INPUT');
    this.data.settings = { ...settings, ...change, version: settings.version + 1 };
    await this.save();
    return ok(this.settingsView());
  }

  private settingsView = (): Settings => ({ ...this.data.settings, has_disarm: this.data.pin !== null });

  private nearby() {
    if (this.clock.now() >= this.presentUntil) return { radius_mi: 2, count: null, suppressed: true, available: false };
    const count = this.world.scenario === 'nobody' ? 0 : 12;
    return { radius_mi: 2, count: count >= 5 ? count : null, suppressed: count < 5, available: true };
  }

  // This phone's own call for help

  private async create(input: CreateEvent, key: string): Promise<HttpResponse> {
    const { event: running, past, settings, friends } = this.data;
    if (input.location && !wellFormed(input.location)) return fail(400, 'INVALID_INPUT');
    const closed = past.find((other) => other.key === key);
    if (closed) return ok(pastView(closed));
    if (running) return running.key === key ? ok(this.view(running)) : fail(409, 'ACTIVE_EVENT_EXISTS');
    const asSaved =
      input.mode === settings.mode &&
      input.friend_radius_mi === settings.friend_radius_mi &&
      input.silent === settings.silent;
    if (!asSaved) return fail(400, 'INVALID_INPUT');
    const capturedAt = input.location && this.capturedAt(input.location);
    const event: StoredEvent = {
      id: this.newId(),
      key,
      level: input.level,
      mode: input.mode,
      startedAt: this.clock.now(),
      // A call counts in any case. A position that may be old is left out.
      locatedAt: capturedAt === null ? null : this.clock.now(),
      capturedAt,
      seq: 0,
      friends: input.mode === 'B' ? 0 : friends.filter((f) => f.notify_on_my_whistle && !f.blocked).length,
    };
    this.data.event = event;
    await this.save();
    return ok(this.view(event), 201);
  }

  /** Contains nothing about the phone. */
  private giveAnchor() {
    const now = this.clock.now();
    for (const [anchor, at] of this.anchors) if (now - at > ANCHOR_MS) this.anchors.delete(anchor);
    const time_anchor = `mock-anchor-${this.newId()}`;
    this.anchors.set(time_anchor, now);
    return { time_anchor, server_time: new Date(now).toISOString(), expires_in_ms: ANCHOR_MS };
  }

  /**
   * The position was measured after its anchor was given out, so it is no older than the anchor.
   * Nobody knows how long the request took, so it counts as exactly that old. null when too old.
   */
  private capturedAt({ age_ms, time_anchor }: LocationSample): number | null {
    const now = this.clock.now();
    const given = this.anchors.get(time_anchor);
    if (given === undefined) return null;
    const age = Math.max(age_ms, now - given);
    return age <= FRESH_MS ? now - age : null;
  }

  private locationState(event: StoredEvent) {
    return { accepted_seq: event.seq, location_status: this.locationStatus(event) };
  }

  private async updateLocation(event: StoredEvent, update: LocationUpdate, key: string): Promise<HttpResponse> {
    if (event.lastUpdate === key) return ok(this.locationState(event));
    const { seq, location } = update;
    if (!wellFormed(location) || !Number.isSafeInteger(seq) || seq < 1) return fail(400, 'INVALID_INPUT');
    const capturedAt = this.capturedAt(location);
    const newer = capturedAt !== null && seq === event.seq + 1 && capturedAt >= (event.capturedAt ?? 0);
    if (!newer) return fail(409, 'STALE_LOCATION');
    event.seq = seq;
    event.lastUpdate = key;
    event.capturedAt = capturedAt;
    event.locatedAt ??= this.clock.now();
    await this.save();
    return ok(this.locationState(event));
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
    const { event, past } = this.data;
    if (event) {
      const { id, key, level, startedAt } = event;
      this.data.past = [...past.slice(-4), { id, key, level, startedAt, endedAt: this.clock.now() }];
    }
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
    const seconds = (this.clock.now() - (event.locatedAt ?? event.startedAt)) / 1000;
    const nearby = event.locatedAt !== null && event.mode !== 'A';
    const friends = event.locatedAt !== null ? event.friends : 0;
    const coming = [
      ...(nearby ? strangers : []),
      ...(friends > 0 ? [{ afterS: FRIEND_ARRIVES_S, from: 'W', distance_mi: 0.5, count: friends } as const] : []),
    ];
    const here =
      this.world.scenario === 'nobody' ? [] : coming.filter((group) => group.afterS <= seconds);
    const steps = nearby ? Math.min(9, Math.floor(seconds / 10)) : 0;
    const reachable = nearby || friends > 0;
    const sent = reachable && seconds >= 2;
    return {
      reachable,
      radius: nearby ? 0.5 + steps * 0.5 : null,
      responders: here.reduce((sum, group) => sum + group.count, 0),
      here,
      sent,
      revision: 1 + steps + here.length + (sent ? 1 : 0),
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
      location_status: this.locationStatus(event),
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

  private locationStatus({ locatedAt, capturedAt }: StoredEvent) {
    if (locatedAt === null) return 'unavailable';
    return this.clock.now() - (capturedAt ?? locatedAt) <= FRESH_MS ? 'fresh' : 'stale';
  }

  // Other people's calls for help

  private friendOf = (alert: StoredAlert) =>
    this.data.friends.find((f) => f.id === alert.friendId && !f.blocked && f.receive_their_whistle);

  private mayRead = (alert: StoredAlert) =>
    this.data.settings.receive_alerts && (alert.friendId === null || this.friendOf(alert) !== undefined);

  private alertView(alert: StoredAlert) {
    const friend = this.friendOf(alert);
    const others = othersAfterS.filter((s) => s * 1000 <= this.clock.now() - alert.startedAt).length;
    const viewer = friend ? 'friend' : alert.responded ? 'responded' : 'notified';
    const place = alert.ended ? null : alert.position;
    return {
      id: alert.id,
      level: alert.level,
      status: alert.ended ? 'ended' : 'active',
      started_at: new Date(alert.startedAt).toISOString(),
      revision: 1 + others + (alert.responded ? 1 : 0) + (alert.ended ? 1 : 0),
      responder_count: others + (alert.responded ? 1 : 0),
      viewer,
      responded: alert.responded,
      ...(friend && !alert.ended ? { friend_profile: { display_name: friend.display_name, avatar_ref: null } } : {}),
      approx_location: place && square(place),
      exact_location: viewer === 'notified' ? null : place && { ...place, accuracy_m: 15 },
      location_status: place ? 'fresh' : 'unavailable',
    };
  }

  // Friends

  private async friendsApi(method: string, path: string, body: unknown): Promise<HttpResponse> {
    this.letPeopleReact();
    const { data } = this;
    const [, , id, , action] = path.split('/');
    let result: HttpResponse;
    if (method === 'GET' && path === '/friends') result = ok(page(data.friends));
    else if (method === 'GET' && path === '/friends/requests') {
      result = ok(page(data.requests.map(({ at: _, ...request }) => request)));
    } else if (method === 'POST' && path === '/friends/invites') {
      const code = `TEST-${this.newId().replace(/-/g, '').slice(-6).toUpperCase()}`;
      data.invites.push({ code, at: this.clock.now() });
      const expires = new Date(this.clock.now() + 24 * 3600_000).toISOString();
      result = ok({ invite_code: code, expires_at: expires }, 201);
    } else if (method === 'POST' && path === '/friends/requests') {
      const { invite_code = '', phone } = body as { invite_code?: string; phone?: string };
      const usable = /^TEST-\w+$/i.test(invite_code) && !data.invites.some((invite) => invite.code === invite_code);
      if (phone) result = ok({ request_id: this.requestByPhone(phone).id, status: 'pending' }, 201);
      else result = usable ? ok({ request_id: this.addRequest('outgoing').id, status: 'pending' }, 201) : notFound;
    } else if (method === 'POST' && id === 'requests' && action === 'decision') {
      result = this.decide(path.split('/')[3]!, (body as { decision: 'accept' | 'decline' }).decision);
    } else {
      const friend = data.friends.find((other) => other.id === id);
      if (!friend) result = notFound;
      else if (method === 'PATCH') result = ok(Object.assign(friend, body as FriendChange));
      else if (method === 'DELETE') {
        data.friends = data.friends.filter((other) => other !== friend);
        result = ok({ deleted: true });
      } else result = notFound;
    }
    await this.save();
    return result;
  }

  private decide(id: string, decision: 'accept' | 'decline'): HttpResponse {
    const request = this.data.requests.find((other) => other.id === id && other.direction === 'incoming');
    if (!request) return notFound;
    if (request.status !== 'pending') return fail(409, 'STALE_REQUEST');
    request.status = decision === 'accept' ? 'accepted' : 'declined';
    if (decision === 'accept') this.addFriend(request.display_name);
    return ok({ status: request.status });
  }

  /** Someone uses the invite, or accepts the request, a few seconds later. */
  private letPeopleReact(): void {
    const { data } = this;
    const ready = ({ at }: { at: number }) => this.clock.now() - at >= REACTION_MS;
    for (const _ of data.invites.filter(ready)) this.addRequest('incoming');
    data.invites = data.invites.filter((invite) => !ready(invite));
    for (const request of data.requests) {
      if (request.direction !== 'outgoing' || request.status !== 'pending' || !ready(request)) continue;
      const name = request.display_name.startsWith('+') ? accountOf(request.display_name) : request.display_name;
      // A number without an account looks like a person who does not answer.
      if (!name) continue;
      request.status = 'accepted';
      this.addFriend(name);
    }
  }

  private freeName(): string {
    const taken = [
      ...this.data.friends,
      ...this.data.requests.filter((request) => request.status === 'pending'),
    ].map((person) => person.display_name);
    return testNames.find((name) => !taken.includes(name)) ?? `Test ${taken.length + 1}`;
  }

  /** Until the other person accepts, all there is to see is the number that was typed in. */
  private requestByPhone(phone: string): StoredRequest {
    const waiting = this.data.requests.find((r) => r.status === 'pending' && r.display_name === phone);
    return waiting ?? this.addRequest('outgoing', phone);
  }

  private addRequest(direction: 'incoming' | 'outgoing', display_name = this.freeName()): StoredRequest {
    const request: StoredRequest = {
      id: this.newId(),
      direction,
      display_name,
      status: 'pending',
      at: this.clock.now(),
    };
    this.data.requests.push(request);
    return request;
  }

  private addFriend(display_name = this.freeName()): StoredFriend {
    const friend = {
      id: this.newId(),
      display_name,
      notify_on_my_whistle: true,
      receive_their_whistle: true,
      blocked: false,
    };
    this.data.friends.push(friend);
    return friend;
  }

  private load(): Promise<void> {
    this.loaded ??= this.store.get(STORE_KEY).then((saved) => {
      if (saved) this.data = { ...empty(), ...(JSON.parse(saved) as Partial<Data>) };
    });
    return this.loaded;
  }

  private save = () => this.store.set(STORE_KEY, JSON.stringify(this.data));
}

/** Structure only. Whether it is recent is another question. */
const wellFormed = ({ lat, lng, accuracy_m, age_ms, time_anchor, ...rest }: LocationSample) =>
  Object.keys(rest).length === 0 &&
  Math.abs(lat) <= 90 &&
  Math.abs(lng) <= 180 &&
  accuracy_m > 0 &&
  Number.isSafeInteger(age_ms) &&
  age_ms >= 0 &&
  age_ms <= FRESH_MS &&
  typeof time_anchor === 'string';

const pastView = ({ id, level, startedAt, endedAt }: PastEvent) => ({
  id,
  level,
  status: 'ended',
  started_at: new Date(startedAt).toISOString(),
  ended_at: new Date(endedAt).toISOString(),
  revision: 1_000,
  radius_mi: null,
  responder_count: 0,
  viewer: 'owner',
  location_status: 'unavailable',
  notification_state: 'unconfirmed',
  approach: [],
});

const ok = (data: unknown, status = 200): HttpResponse => ({ status, body: { data } });
const page = (items: unknown[]) => ({ items, next_cursor: null });
const fail = (status: number, code: string): HttpResponse => ({
  status,
  body: { error: { code, retryable: status === 429 || status === 503 }, trace_id: 'mock' },
});
const notFound = fail(404, 'NOT_FOUND');
