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

/** The owner's view of their own event. */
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

export type Settings = NotifySettings & {
  receive_alerts: boolean;
  /** Whether this account already has a PIN. */
  has_disarm: boolean;
  /** Sent back with a change, so that two phones cannot overwrite each other. */
  version: number;
};
export type SettingsChange = Partial<Omit<Settings, 'version' | 'has_disarm'>>;

export type Point = { lat: number; lng: number };

/** Someone else's event, as far as this person may see it. The backend decides how far that is. */
export type Alert = {
  id: string;
  level: Level;
  status: 'active' | 'ended';
  started_at: string;
  revision: number;
  responder_count: number;
  viewer: 'notified' | 'responded' | 'friend';
  responded: boolean;
  /** Only for friends. */
  friend_name: string | null;
  /** Middle of a map square, never the real position. */
  approx: (Point & { precision_m: number }) | null;
  /** Only after "I might go", or for friends. Kept in memory only. */
  exact: Point | null;
};

export type Nearby = {
  radius_mi: number;
  /** null when there are too few people to say how many. */
  count: number | null;
  /** false when this phone takes no part, so nothing can be said. */
  available: boolean;
};

export type Friend = {
  id: string;
  display_name: string;
  notify_on_my_whistle: boolean;
  receive_their_whistle: boolean;
  blocked: boolean;
};
export type FriendChange = Partial<Pick<Friend, 'notify_on_my_whistle' | 'receive_their_whistle' | 'blocked'>>;
export type FriendRequest = {
  id: string;
  direction: 'incoming' | 'outgoing';
  display_name: string;
  status: 'pending' | 'accepted' | 'declined';
};
export type Invite = { code: string; expires_at: string };

export type CreateEvent = {
  level: Level;
  mode: Mode;
  friend_radius_mi: number;
  device_created_at: string;
  location: ExactLocation | null;
  silent: boolean;
};

export type PinChange = { current_pin?: string; pin: string };
