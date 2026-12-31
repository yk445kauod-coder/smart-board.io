/**
 * Easing functions for the motion engine. Every function maps progress p (0..1)
 * to a value. They are pure: the same p always gives the same value, which is
 * what lets the timeline seek and record frames deterministically.
 *
 * Spring and back/elastic overshoot past 1 on purpose. Every function returns
 * exactly 0 at p <= 0 and exactly 1 at p >= 1, so a finished layer always rests
 * in its final state.
 */

export type EaseFn = (p: number) => number;

/** How a model or a preset writes an easing: a name, a cubic-bezier, a spring, or steps. */
export type EaseSpec =
  | string
  | [number, number, number, number]
  | { spring: { damping?: number; stiffness?: number } }
  | { steps: number };

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

/** CSS-style cubic-bezier(x1, y1, x2, y2). Solves x(t) = p, then returns y(t). */
export function cubicBezier(x1: number, y1: number, x2: number, y2: number): EaseFn {
  const cx = 3 * x1;
  const bx = 3 * (x2 - x1) - cx;
  const ax = 1 - cx - bx;
  const cy = 3 * y1;
  const by = 3 * (y2 - y1) - cy;
  const ay = 1 - cy - by;
  const sampleX = (t: number): number => ((ax * t + bx) * t + cx) * t;
  const sampleY = (t: number): number => ((ay * t + by) * t + cy) * t;
  const slopeX = (t: number): number => (3 * ax * t + 2 * bx) * t + cx;
  return (p: number): number => {
    const x = clamp01(p);
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    // Newton steps first, bisection when Newton does not land on x.
    let t = x;
    for (let i = 0; i < 8; i += 1) {
      const d = slopeX(t);
      if (Math.abs(d) < 1e-6) break;
      t = clamp01(t - (sampleX(t) - x) / d);
    }
    if (Math.abs(sampleX(t) - x) > 1e-5) {
      let lo = 0;
      let hi = 1;
      t = x;
      for (let i = 0; i < 60; i += 1) {
        const v = sampleX(t);
        if (Math.abs(v - x) < 1e-6) break;
        if (v < x) lo = t;
        else hi = t;
        t = (lo + hi) / 2;
      }
    }
    return sampleY(t);
  };
}

/**
 * Damped spring from 0 to 1 (unit mass). `seconds` is how much of the spring's
 * motion the progress range covers; the default settles to within ~0.1%.
 */
export function spring(damping = 14, stiffness = 120, seconds = 1): EaseFn {
  const k = Math.max(1, stiffness);
  const c = Math.max(0.1, damping);
  const w0 = Math.sqrt(k);
  const zeta = c / (2 * w0);
  const span = Math.max(0.2, seconds);
  return (p: number): number => {
    if (p <= 0) return 0;
    if (p >= 1) return 1;
    const tau = p * span;
    if (zeta < 1) {
      const wd = w0 * Math.sqrt(1 - zeta * zeta);
      return 1 - Math.exp(-zeta * w0 * tau) * (Math.cos(wd * tau) + ((zeta * w0) / wd) * Math.sin(wd * tau));
    }
    if (zeta === 1) return 1 - Math.exp(-w0 * tau) * (1 + w0 * tau);
    const s = w0 * Math.sqrt(zeta * zeta - 1);
    const r1 = -zeta * w0 + s;
    const r2 = -zeta * w0 - s;
    return 1 - (r2 * Math.exp(r1 * tau) - r1 * Math.exp(r2 * tau)) / (r2 - r1);
  };
}

const C1 = 1.70158;
const C3 = C1 + 1;
const outBack: EaseFn = (p) => (p <= 0 ? 0 : p >= 1 ? 1 : 1 + C3 * Math.pow(p - 1, 3) + C1 * Math.pow(p - 1, 2));
const inBack: EaseFn = (p) => (p <= 0 ? 0 : p >= 1 ? 1 : C3 * p * p * p - C1 * p * p);

const outElastic: EaseFn = (p) => {
  if (p <= 0) return 0;
  if (p >= 1) return 1;
  return Math.pow(2, -10 * p) * Math.sin((p * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1;
};

const outBounce: EaseFn = (p) => {
  if (p <= 0) return 0;
  if (p >= 1) return 1;
  const n = 7.5625;
  const d = 2.75;
  if (p < 1 / d) return n * p * p;
  if (p < 2 / d) { const q = p - 1.5 / d; return n * q * q + 0.75; }
  if (p < 2.5 / d) { const q = p - 2.25 / d; return n * q * q + 0.9375; }
  const q = p - 2.625 / d;
  return n * q * q + 0.984375;
};

const NAMED: Record<string, EaseFn> = {
  linear: (p) => clamp01(p),
  inquad: cubicBezier(0.55, 0.085, 0.68, 0.53),
  outquad: cubicBezier(0.25, 0.46, 0.45, 0.94),
  inoutquad: cubicBezier(0.455, 0.03, 0.515, 0.955),
  incubic: cubicBezier(0.55, 0.055, 0.675, 0.19),
  outcubic: cubicBezier(0.215, 0.61, 0.355, 1),
  inoutcubic: cubicBezier(0.645, 0.045, 0.355, 1),
  inout: cubicBezier(0.42, 0, 0.58, 1),
  back: outBack,
  outback: outBack,
  inback: inBack,
  elastic: outElastic,
  outelastic: outElastic,
  bounce: outBounce,
  outbounce: outBounce,
  spring: spring(),
};

/** Named easings the motion spec accepts. Unknown names fall back to outCubic. */
export const EASE_NAMES: readonly string[] = Object.keys(NAMED);

export function steps(n: number): EaseFn {
  const count = Math.min(30, Math.max(1, Math.round(n)));
  return (p) => (p <= 0 ? 0 : p >= 1 ? 1 : Math.floor(p * count) / count);
}

/** Turn an easing spec into a function. Anything unreadable becomes outCubic. */
export function resolveEase(spec: EaseSpec | undefined): EaseFn {
  if (typeof spec === 'string') {
    const key = spec.toLowerCase().replace(/[\s_-]/g, '');
    return NAMED[key] ?? NAMED.outcubic!;
  }
  if (Array.isArray(spec) && spec.length === 4 && spec.every((v) => Number.isFinite(v))) {
    const [x1, y1, x2, y2] = spec.map((v) => Math.min(1, Math.max(0, v))) as [number, number, number, number];
    return cubicBezier(x1, y1, x2, y2);
  }
  if (spec && typeof spec === 'object' && 'spring' in spec && spec.spring) {
    const s = spec.spring;
    return spring(Number(s.damping) || 14, Number(s.stiffness) || 120);
  }
  if (spec && typeof spec === 'object' && 'steps' in spec && Number.isFinite(spec.steps)) {
    return steps(spec.steps);
  }
  return NAMED.outcubic!;
}
