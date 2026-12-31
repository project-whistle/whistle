import { directions, type Direction, type Point } from '../domain/types';

export type Route = { towards: Direction; miles: number };

const EARTH_MILES = 3958.8;
const rad = (degrees: number) => (degrees * Math.PI) / 180;

export function route(from: Point, to: Point): Route {
  const [a, b] = [rad(from.lat), rad(to.lat)];
  const turn = rad(to.lng - from.lng);
  const half = Math.sin((b - a) / 2) ** 2 + Math.cos(a) * Math.cos(b) * Math.sin(turn / 2) ** 2;
  const angle = Math.atan2(
    Math.sin(turn) * Math.cos(b),
    Math.cos(a) * Math.sin(b) - Math.sin(a) * Math.cos(b) * Math.cos(turn),
  );
  const eighth = Math.round(angle / (Math.PI / 4));
  return {
    towards: directions[(eighth + 8) % 8]!,
    // One decimal is as exact as anyone gets to see.
    miles: Math.round(2 * EARTH_MILES * Math.asin(Math.min(1, Math.sqrt(half))) * 10) / 10,
  };
}

export const opposite = (direction: Direction): Direction =>
  directions[(directions.indexOf(direction) + 4) % 8]!;
