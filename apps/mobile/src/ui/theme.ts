import type { Level } from '../domain/types';

// Asphalt, reflective silver, and the two colours of safety gear.
export const color = {
  asphalt: '#17191A',
  kerb: '#25292A',
  line: '#434A4B',
  silver: '#E6EAE8',
  dim: '#A9B2B0',
  hivis: '#D8F000',
  signal: '#FF6A45',
  ink: '#17191A',
};

export const levelColor: Record<Level, string> = { need_help: color.hivis, help_now: color.signal };

export const space = { s: 8, m: 16, l: 24, xl: 36 };
export const radius = 14;
/** Shaky hands need more than the usual 44 points. */
export const touch = 60;
