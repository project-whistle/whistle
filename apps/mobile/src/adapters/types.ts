import type { ExactLocation } from '../domain/types';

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

/** The loud whistle. This prototype never plays a sound. */
export interface SirenAdapter {
  start(rhythm: 'intermittent' | 'continuous'): void;
  stop(): void;
}
