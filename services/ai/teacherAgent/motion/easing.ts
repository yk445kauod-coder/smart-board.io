/** Easing curves for the teacher's camera, pointer and entrances. Pure functions, t in [0, 1]. */
export type EaseName = 'inOut' | 'anticipate' | 'out' | 'write';

export const clamp01 = (t: number): number => (t < 0 ? 0 : t > 1 ? 1 : t);

export function easeInOutCubic(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

export function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - clamp01(t), 3);
}

/** A small pull-back (about 6% of the way back) before an eased move to 1. Used for pans only. */
export function easeAnticipate(t: number): number {
  const x = clamp01(t);
  const back = 0.06;
  if (x < 0.2) return -back * easeInOutCubic(x / 0.2);
  return -back + (1 + back) * easeInOutCubic((x - 0.2) / 0.8);
}

/** Handwriting reveal: a gentle ease in and out, close to linear in the middle. */
export function easeWrite(t: number): number {
  const x = clamp01(t);
  return 0.5 * easeInOutCubic(x) + 0.5 * x;
}

export const EASE_FNS: Record<EaseName, (t: number) => number> = {
  inOut: easeInOutCubic,
  anticipate: easeAnticipate,
  out: easeOutCubic,
  write: easeWrite,
};

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}
