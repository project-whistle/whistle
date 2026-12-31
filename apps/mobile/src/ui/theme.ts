import type { Level } from '../domain/types';

export const color = {
  night: '#17191D',
  ember: '#33231F',
  ink: '#2B300A',
  text: '#F4F3EF',
  dim: '#A8ABB0',
  /** Solid, for something that lies on top. */
  raised: '#2B2D32',
  /** See-through white, so panels pick up the glow behind them. */
  panel: 'rgba(255,255,255,0.07)',
  key: 'rgba(255,255,255,0.10)',
  pressed: 'rgba(255,255,255,0.20)',
  line: 'rgba(255,255,255,0.12)',
};

/** Each level is a lit ball: highlight, body and shade, with the ink that is readable on it. */
export const levelLook: Record<Level, { light: string; body: string; shade: string; ink: string }> = {
  need_help: { light: '#F1FA9B', body: '#D9EC3F', shade: '#BED020', ink: '#2B300A' },
  help_now: { light: '#FF8A68', body: '#E04E2B', shade: '#BC3517', ink: '#FFFFFF' },
};

export const space = { s: 8, m: 16, l: 24, xl: 36 };
export const radius = 24;
/** Shaky hands need more than the usual 44 points. */
export const touch = 58;
