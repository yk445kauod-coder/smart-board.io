import type { DrawCtx } from '../../types';
import { K, clamp, label, rr, seg, type Plot } from '../b/kit';

export * from '../b/kit';

/** Arabic or English text, chosen by the reading direction of the card. */
export function tr(d: DrawCtx, ar: string, en: string): string {
  return d.isAr ? ar : en;
}

/** A number clamped to 0..1, or 0 when it is not finite. */
export function frac(v: number): number {
  return Number.isFinite(v) ? clamp(v, 0, 1) : 0;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Smooth ramp from 0 to 1 over the interval [0, 1]. */
export function smooth(t: number): number {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
}

/** Rounded filled box with an optional outline. */
export function box(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: string,
  stroke?: string,
): void {
  ctx.save();
  rr(ctx, x, y, w, h, Math.max(0, Math.min(r, w / 2, h / 2)));
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = stroke;
    ctx.stroke();
  }
  ctx.restore();
}

/** Horizontal meter: grey track with a coloured fill for a value in 0..1. */
export function meter(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, f: number, color: string): void {
  box(ctx, x, y, w, h, h / 2, K.grid);
  const fw = w * frac(f);
  if (fw > 0.5) box(ctx, x, y, fw, h, h / 2, color);
}

/** Coloured dot with a short label. In Arabic the dot sits on the right and the text runs left. */
export function legend(ctx: CanvasRenderingContext2D, x: number, y: number, color: string, text: string, rtl = false): void {
  ctx.beginPath();
  ctx.arc(x, y, 5, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
  if (rtl) label(ctx, text, x - 10, y, { size: 12, color: K.sub, weight: 600, align: 'right' });
  else label(ctx, text, x + 10, y, { size: 12, color: K.sub, weight: 600 });
}

/** Draw y = fn(x) inside a plot, breaking the line where the value leaves [yLo, yHi]. */
export function strokeFn(
  ctx: CanvasRenderingContext2D,
  pl: Plot,
  fn: (x: number) => number,
  x0: number,
  x1: number,
  yLo: number,
  yHi: number,
  color: string,
  width = 2.5,
  dash: number[] = [],
): void {
  const runs: number[][][] = [];
  let cur: number[][] = [];
  const n = 240;
  for (let i = 0; i <= n; i++) {
    const x = x0 + ((x1 - x0) * i) / n;
    const y = fn(x);
    if (Number.isFinite(y) && y >= yLo && y <= yHi) {
      cur.push([pl.X(x), pl.Y(y)]);
    } else {
      if (cur.length > 1) runs.push(cur);
      cur = [];
    }
  }
  if (cur.length > 1) runs.push(cur);
  for (const r of runs) seg(ctx, r, color, width, dash);
}

/** Error function (Abramowitz and Stegun 7.1.26, error below 2e-7). */
export function erf(x: number): number {
  const s = x < 0 ? -1 : 1;
  const ax = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * ax);
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-ax * ax);
  return s * y;
}

/** Standard normal cumulative distribution function. */
export function normCdf(z: number): number {
  return 0.5 * (1 + erf(z / Math.SQRT2));
}
