import type { Approach, Level, Point } from '../domain/types';

/** Everyone here is invented. */
export type StoredFriend = {
  id: string;
  display_name: string;
  notify_on_my_whistle: boolean;
  receive_their_whistle: boolean;
  blocked: boolean;
};
export type StoredRequest = {
  id: string;
  direction: 'incoming' | 'outgoing';
  display_name: string;
  status: 'pending' | 'accepted' | 'declined';
  at: number;
};
export type StoredAlert = {
  id: string;
  level: Level;
  startedAt: number;
  friendId: string | null;
  responded: boolean;
  ended: boolean;
  position: Point;
};

export const testNames = ['Alex (test)', 'Lin (test)', 'Sam (test)', 'Maya (test)', 'Chen (test)'];

/** Strangers who tap "I might go", by seconds since the start. */
export const strangers: ({ afterS: number } & Approach)[] = [
  { afterS: 6, from: 'N', distance_mi: 0.4, count: 1 },
  { afterS: 14, from: 'N', distance_mi: 0.3, count: 2 },
  { afterS: 24, from: 'E', distance_mi: 0.2, count: 1 },
];

/** Others who respond to an alert this phone received. */
export const othersAfterS = [0, 0, 9, 21];

/** In the ocean, about 0.4 miles from where the simulated phone is. */
export const alertPosition: Point = { lat: 0.0042, lng: 0.0045 };

/** The middle of a map square, as the backend would give it. */
export function square({ lat, lng }: Point) {
  const size = 0.004;
  const middle = (value: number) => Math.floor(value / size) * size + size / 2;
  return { cell_id: 'mock', lat: middle(lat), lng: middle(lng), precision_m: 450 };
}
