// Shapes used by the app, following the app API contract 0.1.

export type Level = 'need_help' | 'help_now';
export type Mode = 'A' | 'B' | 'AB';
export const directions = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const;
export type Direction = (typeof directions)[number];
export type NotificationState = 'queued' | 'partial' | 'accepted' | 'unconfirmed';
export type LocationStatus = 'fresh' | 'stale' | 'unavailable';

export type ExactLocation = {
  lat: number;
  lng: number;
  accuracy_m: number;
  captured_at: string;
};

export type Approach = { from: Direction; distance_mi: number; count: number };

/** The owner's view of their own event. The responder's view comes in stage 2. */
export type OwnEvent = {
  id: string;
  level: Level;
  status: 'active' | 'ended';
  started_at: string;
  revision: number;
  /** null when nobody is being notified by distance. */
  radius_mi: number | null;
  /** People who tapped "I might go". It never means they arrived. */
  responder_count: number;
  location_status: LocationStatus;
  notification_state: NotificationState;
  approach: Approach[];
};

export type NotifySettings = { mode: Mode; friend_radius_mi: number; silent: boolean };

export type CreateEvent = {
  level: Level;
  mode: Mode;
  friend_radius_mi: number;
  device_created_at: string;
  location: ExactLocation | null;
  silent: boolean;
};

export type PinChange = { current_pin?: string; pin: string; decoy_pin: string | null };
