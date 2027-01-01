import {
  directions,
  type Alert,
  type Approach,
  type Friend,
  type FriendRequest,
  type Invite,
  type LocationClock,
  type LocationState,
  type Nearby,
  type OwnEvent,
  type Point,
  type Settings,
} from '../domain/types';

/** Bad data is an error. The app never fills in a guess. */
export class BadDataError extends Error {
  constructor(field: string) {
    // Name the field only. Values may contain a location.
    super(`Unexpected value: ${field}`);
    this.name = 'BadDataError';
  }
}

type Fields = Record<string, unknown>;

export function record(value: unknown): Fields {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new BadDataError('object');
  return value as Fields;
}

function text(from: Fields, field: string): string {
  const value = from[field];
  if (typeof value !== 'string' || value === '') throw new BadDataError(field);
  return value;
}

function time(from: Fields, field: string): string {
  const value = text(from, field);
  if (Number.isNaN(Date.parse(value))) throw new BadDataError(field);
  return value;
}

function number(from: Fields, field: string, min: number): number {
  const value = from[field];
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min) throw new BadDataError(field);
  return value;
}

function count(from: Fields, field: string): number {
  const value = number(from, field, 0);
  if (!Number.isInteger(value)) throw new BadDataError(field);
  return value;
}

function oneOf<T extends string>(from: Fields, field: string, allowed: readonly T[]): T {
  const value = from[field];
  const match = allowed.find((item) => item === value);
  if (match === undefined) throw new BadDataError(field);
  return match;
}

function bool(from: Fields, field: string): boolean {
  const value = from[field];
  if (typeof value !== 'boolean') throw new BadDataError(field);
  return value;
}

function asApproach(value: unknown): Approach {
  const from = record(value);
  return {
    from: oneOf(from, 'from', directions),
    distance_mi: number(from, 'distance_mi', 0),
    count: count(from, 'count'),
  };
}

export function asOwnEvent(value: unknown): OwnEvent {
  const from = record(value);
  if (from.viewer !== 'owner') throw new BadDataError('viewer');
  const approach = from.approach ?? [];
  if (!Array.isArray(approach)) throw new BadDataError('approach');
  // Coordinates in the reply are deliberately dropped: this screen never needs them.
  return {
    id: text(from, 'id'),
    level: oneOf(from, 'level', ['need_help', 'help_now']),
    status: oneOf(from, 'status', ['active', 'ended']),
    started_at: time(from, 'started_at'),
    revision: count(from, 'revision'),
    radius_mi: from.radius_mi === null ? null : number(from, 'radius_mi', 0),
    responder_count: count(from, 'responder_count'),
    location_status: oneOf(from, 'location_status', ['fresh', 'stale', 'unavailable']),
    notification_state: oneOf(from, 'notification_state', ['queued', 'partial', 'accepted', 'unconfirmed']),
    approach: approach.map(asApproach),
  };
}

function asPoint(value: unknown): Point {
  const from = record(value);
  const [lat, lng] = [number(from, 'lat', -90), number(from, 'lng', -180)];
  if (lat > 90 || lng > 180) throw new BadDataError('position');
  return { lat, lng };
}

export function asAlert(value: unknown): Alert {
  const from = record(value);
  const viewer = oneOf(from, 'viewer', ['notified', 'responded', 'friend']);
  const status = oneOf(from, 'status', ['active', 'ended']);
  const running = status === 'active';
  // The app never shows more than this viewer may see, even if a reply contained it.
  const mayKnow = running && viewer !== 'notified';
  const square = running && from.approx_location ? record(from.approx_location) : null;
  return {
    id: text(from, 'id'),
    level: oneOf(from, 'level', ['need_help', 'help_now']),
    status,
    started_at: time(from, 'started_at'),
    revision: count(from, 'revision'),
    responder_count: count(from, 'responder_count'),
    viewer,
    responded: bool(from, 'responded'),
    friend_name:
      viewer === 'friend' && from.friend_profile ? text(record(from.friend_profile), 'display_name') : null,
    approx: square && { ...asPoint(square), precision_m: number(square, 'precision_m', 0) },
    exact: mayKnow && from.exact_location ? asPoint(from.exact_location) : null,
  };
}

export function asLocationClock(value: unknown): LocationClock {
  const from = record(value);
  return {
    time_anchor: text(from, 'time_anchor'),
    expires_in_ms: count(from, 'expires_in_ms'),
  };
}

export function asLocationState(value: unknown): LocationState {
  const from = record(value);
  return {
    accepted_seq: count(from, 'accepted_seq'),
    location_status: oneOf(from, 'location_status', ['fresh', 'stale', 'unavailable']),
  };
}

export function asNearby(value: unknown): Nearby {
  const from = record(value);
  return {
    radius_mi: number(from, 'radius_mi', 0),
    count: from.count === null || from.suppressed === true ? null : count(from, 'count'),
    available: bool(from, 'available'),
  };
}

export function asFriend(value: unknown): Friend {
  const from = record(value);
  return {
    id: text(from, 'id'),
    display_name: text(from, 'display_name'),
    notify_on_my_whistle: bool(from, 'notify_on_my_whistle'),
    receive_their_whistle: bool(from, 'receive_their_whistle'),
    blocked: bool(from, 'blocked'),
  };
}

export function asFriendRequest(value: unknown): FriendRequest {
  const from = record(value);
  return {
    id: text(from, 'id'),
    direction: oneOf(from, 'direction', ['incoming', 'outgoing']),
    display_name: text(from, 'display_name'),
    status: oneOf(from, 'status', ['pending', 'accepted', 'declined']),
  };
}

export function asInvite(value: unknown): Invite {
  const from = record(value);
  return { code: text(from, 'invite_code'), expires_at: time(from, 'expires_at') };
}

export function asPage<T>(value: unknown, read: (item: unknown) => T): { items: T[]; next: string | null } {
  const from = record(value);
  if (!Array.isArray(from.items)) throw new BadDataError('items');
  return {
    items: from.items.map(read),
    next: from.next_cursor === null ? null : text(from, 'next_cursor'),
  };
}

export function asSettings(value: unknown): Settings {
  const from = record(value);
  return {
    mode: oneOf(from, 'mode', ['A', 'B', 'AB']),
    friend_radius_mi: number(from, 'friend_radius_mi', 0),
    silent: bool(from, 'silent'),
    receive_alerts: bool(from, 'receive_alerts'),
    has_disarm: bool(from, 'has_disarm'),
    version: count(from, 'version'),
  };
}

export function asAccepted(value: unknown): void {
  if (record(value).accepted !== true) throw new BadDataError('accepted');
}
