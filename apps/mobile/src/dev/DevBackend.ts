import type { Level } from '../domain/types';

/** What the developer panel can do to a backend, whichever one is in use. */
export interface DevBackend {
  /** null when it does not answer. */
  truth(): Promise<{ running: boolean; responders: number; alerts: number } | null>;
  simulateAlert(level: Level, fromFriend: boolean): Promise<void>;
  endAlerts(): Promise<void>;
  simulateFriendRequest(): Promise<void>;
  reset(): Promise<void>;
}
