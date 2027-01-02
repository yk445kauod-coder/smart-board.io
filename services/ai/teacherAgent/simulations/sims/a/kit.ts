import type { Readout } from '../../types';
/**
 * Shared drawing helpers for batch A (mechanics, thermal, fluids). Everything is drawn in CSS
 * pixels on a white card, with labelled axes and units. No network, no images.
 */
import { arrow, line, text } from '../../core/draw';

export type Ctx = CanvasRenderingContext2D;
export type Pt = [number, number];

export const INK = '#0f172a';
export const MUTED = '#64748b';
export const GRID = '#e2e8f0';
export const AXIS = '#94a3b8';
export const BLUE = '#2563eb';
export const RED = '#dc2626';
export const GREEN = '#16a34a';
export const ORANGE = '#ea580c';
export const PURPLE = '#7c3aed';
export const TEAL = '#0d9488';
export const AMBER = '#d97706';
export const STEEL = '#94a3b8';
export const WOOD = '#d6a46a';

export function L(isAr: boolean, ar: string, en: string): string {
  return isAr ? ar : en;
}

export function fin(n: number, fallback = 0): number {
  return Number.isFinite(n) ? n : fallback;
}

export function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, fin(v, lo)));
}

export function push<T>(arr: T[], v: T, max: number): void {
  arr.push(v);
  if (arr.length > max) arr.splice(0, arr.length - max);
}

/** Box-Muller normal deviate from a uniform generator. */
export function gauss(r: () => number): number {
  const u = Math.max(1e-12, r());
  const v = r();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

export function paper(ctx: Ctx, w: number, h: number): void {
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);
}

export function label(
  ctx: Ctx,
  s: string,
  x: number,
  y: number,
  o: { size?: number; color?: string; align?: CanvasTextAlign; weight?: number } = {},
): void {
  text(ctx, s, x, y, { size: o.size ?? 13, color: o.color ?? INK, align: o.align ?? 'left', weight: o.weight ?? 600 });
}

/** Rounded rectangle with an optional outline. Width and height must be positive. */
export function rect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number, fill: string, stroke?: string): void {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
}

export function poly(ctx: Ctx, pts: Pt[], fill: string, stroke?: string): void {
  if (pts.length < 3) return;
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
}

export function dot(ctx: Ctx, x: number, y: number, r: number, fill: string): void {
  ctx.beginPath();
  ctx.arc(x, y, Math.max(0.5, r), 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
}

/** Arrow from (x, y) with canvas offsets (dx, dy). Skips tiny vectors. Name sits beside the tip. */
export function vec(ctx: Ctx, x: number, y: number, dx: number, dy: number, color: string, name = ''): void {
  const len = Math.hypot(dx, dy);
  if (!Number.isFinite(len) || len < 3) return;
  arrow(ctx, x, y, x + dx, y + dy, color, 2.5);
  if (name) {
    const nx = -dy / len;
    const ny = dx / len;
    label(ctx, name, x + dx + nx * 13, y + dy + ny * 13, { size: 13, color, align: 'center' });
  }
}

export interface Frame {
  X: (x: number) => number;
  Y: (y: number) => number;
}

function tick(v: number): string {
  const a = Math.abs(v);
  if (a >= 10) return v.toFixed(0);
  if (a >= 1 || a === 0) return v.toFixed(1);
  return v.toFixed(2);
}

/** White plot box with light grid, tick numbers and axis titles. Returns data-to-pixel maps. */
export function axes(
  ctx: Ctx,
  x0: number,
  y0: number,
  w: number,
  h: number,
  xr: Pt,
  yr: Pt,
  xl: string,
  yl: string,
  n = 4,
): Frame {
  const [ax, bx] = xr;
  const [ay, by] = yr;
  const sx = bx - ax || 1;
  const sy = by - ay || 1;
  const X = (x: number) => x0 + ((x - ax) / sx) * w;
  const Y = (y: number) => y0 + h - ((y - ay) / sy) * h;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x0, y0, w, h);
  for (let i = 0; i <= n; i++) {
    const vx = ax + (sx * i) / n;
    const vy = ay + (sy * i) / n;
    line(ctx, [[X(vx), y0], [X(vx), y0 + h]], GRID, 1);
    line(ctx, [[x0, Y(vy)], [x0 + w, Y(vy)]], GRID, 1);
    label(ctx, tick(vx), X(vx), y0 + h + 10, { size: 11, color: MUTED, align: 'center', weight: 400 });
    label(ctx, tick(vy), x0 - 6, Y(vy), { size: 11, color: MUTED, align: 'right', weight: 400 });
  }
  ctx.strokeStyle = AXIS;
  ctx.lineWidth = 1.2;
  ctx.strokeRect(x0, y0, w, h);
  label(ctx, xl, x0 + w / 2, y0 + h + 26, { size: 12, align: 'center', color: MUTED });
  ctx.save();
  ctx.translate(Math.max(12, x0 - 40), y0 + h / 2);
  ctx.rotate(-Math.PI / 2);
  label(ctx, yl, 0, 0, { size: 12, align: 'center', color: MUTED });
  ctx.restore();
  return { X, Y };
}

/** Zigzag spring between two points, drawn with `coils` turns and half-width `amp`. */
export function coil(ctx: Ctx, x1: number, y1: number, x2: number, y2: number, amp: number, coils: number, color: string, width = 2): void {
  const len = Math.hypot(x2 - x1, y2 - y1) || 1;
  const nx = -(y2 - y1) / len;
  const ny = (x2 - x1) / len;
  const n = Math.max(2, Math.round(coils * 2));
  const pts: Pt[] = [[x1, y1]];
  for (let i = 1; i < n; i++) {
    const t = i / n;
    const side = i % 2 === 1 ? amp : -amp;
    pts.push([x1 + (x2 - x1) * t + nx * side, y1 + (y2 - y1) * t + ny * side]);
  }
  pts.push([x2, y2]);
  line(ctx, pts, color, width);
}

/** Ground line with hatching under it. */
export function ground(ctx: Ctx, x0: number, x1: number, y: number): void {
  line(ctx, [[x0, y], [x1, y]], '#475569', 2);
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 1;
  for (let x = x0; x <= x1; x += 9) {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - 7, y + 7);
    ctx.stroke();
  }
}

/** Square block centred on (cx, cy), optional short label inside. */
export function blockSq(ctx: Ctx, cx: number, cy: number, s: number, fill: string, text0?: string): void {
  rect(ctx, cx - s / 2, cy - s / 2, s, s, 6, fill, 'rgba(15,23,42,0.35)');
  if (text0) label(ctx, text0, cx, cy, { size: 13, color: '#ffffff', align: 'center' });
}

/** Filled horizontal bar: `frac` in [0, 1]. */
export function bar(ctx: Ctx, x: number, y: number, w: number, h: number, frac: number, color: string): void {
  const f = clamp(frac, 0, 1);
  rect(ctx, x, y, w, h, h / 2, GRID);
  if (f > 0.002) rect(ctx, x, y, Math.max(h, w * f), h, h / 2, color);
}

/** Isometric projection of world (x, y up, z) to canvas pixels, scale k pixels per unit. */
export function iso(cx: number, cy: number, k: number): (x: number, y: number, z: number) => Pt {
  return (x, y, z) => [cx + (x - z) * 0.866 * k, cy - y * k + (x + z) * 0.5 * k];
}

export { line, arrow, text };

/** Readout with the bilingual label; unit is left out when empty. */
export function R(key: string, ar: string, en: string, value: number, unit: string, digits = 2): Readout {
  return { key, label: { ar, en }, value: fin(value), digits, ...(unit ? { unit } : {}) };
}
