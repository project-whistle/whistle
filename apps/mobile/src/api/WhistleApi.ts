import type {
  Alert,
  CreateEvent,
  Direction,
  Friend,
  FriendChange,
  FriendRequest,
  Invite,
  LocationClock,
  LocationSample,
  LocationState,
  Nearby,
  OwnEvent,
  PinChange,
  Settings,
  SettingsChange,
} from '../domain/types';
import {
  asAccepted,
  asAlert,
  asFriend,
  asFriendRequest,
  asInvite,
  asLocationClock,
  asLocationState,
  asNearby,
  asOwnEvent,
  asPage,
  asSettings,
  BadDataError,
  record,
} from './decode';
import { TransportError, type HttpRequest, type Transport } from './transport';

export type ApiErrorKind = 'offline' | 'timeout' | 'bad_data' | 'http';

export class ApiError extends Error {
  constructor(
    readonly kind: ApiErrorKind,
    readonly status: number | null = null,
    readonly code: string | null = null,
    readonly retryAfterS: number | null = null,
  ) {
    super(code ?? kind);
    this.name = 'ApiError';
  }

  /** The request may or may not have taken effect, so only a same-key retry is safe. */
  get outcomeUnknown(): boolean {
    return this.kind !== 'http' || this.status === 429 || (this.status !== null && this.status >= 500);
  }
}

export interface WhistleApi {
  getSettings(): Promise<Settings>;
  changeSettings(version: number, change: SettingsChange, key: string): Promise<Settings>;
  setPin(change: PinChange, key: string): Promise<void>;
  getActiveEvent(): Promise<OwnEvent | null>;
  getEvent(id: string): Promise<OwnEvent>;
  createEvent(input: CreateEvent, key: string): Promise<OwnEvent>;
  /** Contains no position. It is fetched before one is measured. */
  getLocationClock(): Promise<LocationClock>;
  getLocationState(id: string): Promise<LocationState>;
  /** `seq` has to be the accepted one plus 1. */
  updateLocation(id: string, seq: number, location: LocationSample, key: string): Promise<LocationState>;
  disarm(id: string, pin: string, key: string): Promise<void>;

  getAlerts(): Promise<Alert[]>;
  getAlert(id: string): Promise<Alert>;
  respond(id: string, note: string | null, key: string): Promise<Alert>;
  reportApproach(id: string, from: Direction, miles: number, key: string): Promise<void>;
  /** Makes this phone known, so that it can be told about calls for help. */
  registerDevice(id: string, key: string): Promise<void>;
  /** Which map square this phone is in. Has to be repeated: the backend forgets it after a minute. */
  enterSquare(deviceId: string, square: string, key: string): Promise<void>;
  leaveSquare(key: string): Promise<void>;
  getNearby(): Promise<Nearby>;

  getFriends(): Promise<Friend[]>;
  getFriendRequests(): Promise<FriendRequest[]>;
  createInvite(key: string): Promise<Invite>;
  requestFriend(code: string, key: string): Promise<void>;
  /**
   * Proposed, not in contract 0.2. The answer must be the same whether or not the number has an
   * account, so that nobody can find out who uses the app.
   */
  requestFriendByPhone(phone: string, key: string): Promise<void>;
  decideRequest(id: string, decision: 'accept' | 'decline', key: string): Promise<void>;
  changeFriend(id: string, change: FriendChange, key: string): Promise<void>;
  deleteFriend(id: string, key: string): Promise<void>;
}

/** Lists come in pages of 50. This many pages is far beyond any real list. */
const MAX_PAGES = 20;

export function createWhistleApi(transport: Transport): WhistleApi {
  async function call(request: HttpRequest): Promise<unknown> {
    let response;
    try {
      response = await transport.send(request);
    } catch (error) {
      // Whatever went wrong, the screen must get an answer. Unexpected means "unclear".
      throw new ApiError(error instanceof TransportError ? error.kind : 'timeout');
    }
    const { status, body, retryAfterS } = response;
    if (status >= 200 && status < 300) {
      return decode(() => {
        const envelope = record(body);
        if (!('data' in envelope)) throw new BadDataError('data');
        return envelope.data;
      });
    }
    const code = decode(() => {
      const value = record(record(body).error).code;
      if (typeof value !== 'string') throw new BadDataError('error.code');
      return value;
    });
    throw new ApiError('http', status, code, retryAfterS ?? null);
  }

  function decode<T>(read: () => T): T {
    try {
      return read();
    } catch (error) {
      if (error instanceof BadDataError) throw new ApiError('bad_data');
      throw error;
    }
  }

  async function list<T>(path: string, read: (item: unknown) => T): Promise<T[]> {
    const items: T[] = [];
    let cursor: string | null = null;
    for (let i = 0; i < MAX_PAGES; i++) {
      const query: string = cursor === null ? '' : `?cursor=${encodeURIComponent(cursor)}`;
      const data = await call({ method: 'GET', path: path + query });
      const page = decode(() => asPage(data, read));
      items.push(...page.items);
      cursor = page.next;
      if (cursor === null) break;
    }
    return items;
  }

  return {
    async getSettings() {
      const data = await call({ method: 'GET', path: '/me' });
      return decode(() => asSettings(record(data).settings));
    },
    async changeSettings(version, change, idempotencyKey) {
      const body = { expected_version: version, ...change };
      const data = await call({ method: 'PATCH', path: '/me/settings', body, idempotencyKey });
      return decode(() => asSettings(data));
    },
    async setPin(change, idempotencyKey) {
      await call({ method: 'PUT', path: '/me/disarm', body: change, idempotencyKey });
    },
    async getActiveEvent() {
      const data = await call({ method: 'GET', path: '/events/active' });
      return data === null ? null : decode(() => asOwnEvent(data));
    },
    async getEvent(id) {
      const data = await call({ method: 'GET', path: `/events/${id}` });
      return decode(() => asOwnEvent(data));
    },
    async createEvent(body, idempotencyKey) {
      const data = await call({ method: 'POST', path: '/events', body, idempotencyKey });
      return decode(() => asOwnEvent(data));
    },
    async getLocationClock() {
      const data = await call({ method: 'GET', path: '/location-clock' });
      return decode(() => asLocationClock(data));
    },
    async getLocationState(id) {
      const data = await call({ method: 'GET', path: `/events/${id}/location` });
      return decode(() => asLocationState(data));
    },
    async updateLocation(id, seq, location, idempotencyKey) {
      const data = await call({
        method: 'PUT',
        path: `/events/${id}/location`,
        body: { seq, location },
        idempotencyKey,
      });
      return decode(() => asLocationState(data));
    },
    async disarm(id, pin, idempotencyKey) {
      const data = await call({
        method: 'POST',
        path: `/events/${id}/disarm`,
        body: { pin },
        idempotencyKey,
      });
      decode(() => asAccepted(data));
    },

    getAlerts: () => list('/alerts', asAlert),
    async getAlert(id) {
      const data = await call({ method: 'GET', path: `/events/${id}` });
      return decode(() => asAlert(data));
    },
    async respond(id, note, idempotencyKey) {
      const body = note ? { action: 'might_go', note } : { action: 'might_go' };
      const data = await call({ method: 'POST', path: `/events/${id}/responses`, body, idempotencyKey });
      return decode(() => asAlert(data));
    },
    async reportApproach(id, from, miles, idempotencyKey) {
      const body = { from, distance_mi: miles };
      await call({ method: 'PUT', path: `/events/${id}/approach`, body, idempotencyKey });
    },
    async registerDevice(id, idempotencyKey) {
      // There are no real push messages yet, so the push token is a made-up one.
      const body = { platform: 'mock', push_token: `mock-${id}`, alerts_enabled: true };
      await call({ method: 'PUT', path: `/me/devices/${id}`, body, idempotencyKey });
    },
    async enterSquare(deviceId, square, idempotencyKey) {
      const body = { device_id: deviceId, cell_id: square };
      await call({ method: 'PUT', path: '/me/presence', body, idempotencyKey });
    },
    async leaveSquare(idempotencyKey) {
      await call({ method: 'DELETE', path: '/me/presence', idempotencyKey });
    },
    async getNearby() {
      const data = await call({ method: 'GET', path: '/community/nearby' });
      return decode(() => asNearby(data));
    },

    getFriends: () => list('/friends', asFriend),
    getFriendRequests: () => list('/friends/requests', asFriendRequest),
    async createInvite(idempotencyKey) {
      const data = await call({ method: 'POST', path: '/friends/invites', body: {}, idempotencyKey });
      return decode(() => asInvite(data));
    },
    async requestFriend(code, idempotencyKey) {
      await call({ method: 'POST', path: '/friends/requests', body: { invite_code: code }, idempotencyKey });
    },
    async requestFriendByPhone(phone, idempotencyKey) {
      await call({ method: 'POST', path: '/friends/requests', body: { phone }, idempotencyKey });
    },
    async decideRequest(id, decision, idempotencyKey) {
      const path = `/friends/requests/${id}/decision`;
      await call({ method: 'POST', path, body: { decision }, idempotencyKey });
    },
    async changeFriend(id, body, idempotencyKey) {
      await call({ method: 'PATCH', path: `/friends/${id}`, body, idempotencyKey });
    },
    async deleteFriend(id, idempotencyKey) {
      await call({ method: 'DELETE', path: `/friends/${id}`, idempotencyKey });
    },
  };
}
