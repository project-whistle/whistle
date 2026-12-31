import { directions, type Approach, type NotifySettings, type OwnEvent } from '../domain/types';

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

export function asNotifySettings(value: unknown): NotifySettings {
  const from = record(value);
  return {
    mode: oneOf(from, 'mode', ['A', 'B', 'AB']),
    friend_radius_mi: number(from, 'friend_radius_mi', 0),
    silent: bool(from, 'silent'),
  };
}

export function asAccepted(value: unknown): void {
  if (record(value).accepted !== true) throw new BadDataError('accepted');
}
