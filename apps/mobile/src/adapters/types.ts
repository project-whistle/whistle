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

/** The loud whistle. This prototype never plays a sound. */
export interface SirenAdapter {
  start(rhythm: 'intermittent' | 'continuous'): void;
  stop(): void;
}
