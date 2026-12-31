import type { ExactLocation, Level, OwnEvent, Point } from '../domain/types';

/** Small, private, on-device storage. */
export interface KeyValueStore {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
}

export interface LocationAdapter {
  /** null when the phone cannot give a position. */
  current(): Promise<ExactLocation | null>;
}

/** Leads the person to a place. The real one would hand over to a map app. */
export interface NavigationAdapter {
  /** Called again when the place moves. */
  lead(to: Point): void;
  stop(): void;
}

/** Recordings of the person's own calls. They belong to that person only. */
export type Recording = {
  id: string;
  level: Level;
  started_at: number;
  ended_at: number | null;
  parts: { uploaded: number; total: number };
  /** Nobody can delete it before this time. null when it is not locked. */
  locked_until: number | null;
  deleted_on: number;
  export: 'none' | 'preparing' | 'ready';
};
export interface RecordingsAdapter {
  /** The person's own running call, or null when there is none. */
  follow(running: OwnEvent | null): Promise<void>;
  list(): Promise<Recording[]>;
  export(id: string): Promise<void>;
  /** false when it is locked. */
  remove(id: string): Promise<boolean>;
  reset(): Promise<void>;
}

/** `call` is for whoever needs help, `answer` for whoever is coming. */
export type WhistleSound = 'call' | 'answer';

/** The whistle that a person blows by hand. */
export interface WhistleAdapter {
  /** 0 rounds means until it is stopped. Gives the volume of the phone, from 0 to 1. */
  play(sound: WhistleSound, rounds: number): Promise<number>;
  stop(): Promise<void>;
}

/** One person the user picked from the address book. The number has its country code (E.164). */
export type Contact = { name: string; phone: string };

/** Lets the person send a text with an app of their choice. false when they changed their mind. */
export type ShareAdapter = (message: string) => Promise<boolean>;

/** The whistle that starts by itself with a call. This prototype never plays it. */
export interface SirenAdapter {
  start(rhythm: 'intermittent' | 'continuous'): void;
  stop(): void;
}
