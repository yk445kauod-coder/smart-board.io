/** Entrance timing per element kind. Durations are kept between 150 and 600 ms. */
export type EntranceKind = 'write' | 'slide' | 'draw' | 'scale';

export interface EntranceSpec {
  kind: EntranceKind;
  delayMs: number;
  durationMs: number;
}

export const ENTRANCE_MIN_MS = 150;
export const ENTRANCE_MAX_MS = 600;
/** Gap between two elements of one batch, so they arrive in order rather than all at once. */
export const STAGGER_MS = 120;
const STAGGER_CAP = 8;

const clampMs = (ms: number): number => Math.min(ENTRANCE_MAX_MS, Math.max(ENTRANCE_MIN_MS, ms));

export function entranceFor(kind: string | undefined, index: number): EntranceSpec {
  const delayMs = Math.min(index, STAGGER_CAP) * STAGGER_MS;
  switch (kind) {
    case 'text':
      return { kind: 'write', delayMs, durationMs: clampMs(520) };
    case 'image':
      return { kind: 'scale', delayMs, durationMs: clampMs(560) };
    case 'shape':
    case 'arrow':
      return { kind: 'draw', delayMs, durationMs: clampMs(460) };
    default:
      return { kind: 'slide', delayMs, durationMs: clampMs(420) };
  }
}

/** How long a sentence takes to read aloud, in ms (used when no real audio timing is known). */
export function estimateReadMs(text: string): number {
  const chars = [...text.trim()].length;
  return Math.min(6000, Math.max(1200, 600 + chars * 55));
}

export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
