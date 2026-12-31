import type { Params } from '../types';

export function num(p: Params, key: string, fallback = 0): number {
  const v = p[key];
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

export function flag(p: Params, key: string, fallback = false): boolean {
  const v = p[key];
  return typeof v === 'boolean' ? v : fallback;
}

export const COLORS = {
  ink: '#0f172a',
  muted: '#475569',
  accent: '#2563eb',
  warm: '#ea580c',
  ok: '#16a34a',
  grid: '#e2e8f0',
  ball: '#dc2626',
  rod: '#334155',
};

/** Finite numbers only: a readout must never show NaN. */
export function finite(n: number, fallback = 0): number {
  return Number.isFinite(n) ? n : fallback;
}
