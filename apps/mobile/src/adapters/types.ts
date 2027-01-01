import type { Level, OwnEvent, Point } from '../domain/types';

/** Small, private, on-device storage. */
export interface KeyValueStore {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
}

/** A position that this phone measured itself. */
export type Fix = Point & {
  accuracy_m: number;
  /**
   * When it was measured, counted like `Clock.elapsed()`. null when the phone cannot tell, as with a
   * position out of some cache. The moment it was handed over does not count.
   */
  takenAt: number | null;
};

export interface LocationAdapter {
  /** Measures anew. null when the phone cannot give a position. */
  current(): Promise<Fix | null>;
}

/** Turns a short secret into 64 hex digits, slowly on purpose, so that guessing takes long. */
export type SlowHash = (secret: string, salt: string) => Promise<string>;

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

/** One for each kind of call for help, and one for whoever is coming. */
export type WhistleSound = Level | 'coming';

/** The whistle that a person turns on and off by hand. */
export interface WhistleAdapter {
  /**
   * Repeats until it is stopped. With a title it can also be stopped on the lock screen. With null
   * only the app can stop it, and it comes back after a phone call. The volume is from 0 to 1.
   */
  play(sound: WhistleSound, title: string | null): Promise<{ volume: number; headphones: boolean }>;
  stop(): Promise<void>;
  /** Something other than `stop` ended it, such as the lock screen. Gives a way to stop listening. */
  onStopped(listener: () => void): () => void;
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
