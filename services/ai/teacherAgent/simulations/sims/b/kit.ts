import type { DrawCtx, Readout } from '../../types';
import { finite } from '../util';

/** Shared look for the batch B simulations: white card, clear colours, labelled axes. */
export const K = {
  bg: '#f1f5f9',
  card: '#ffffff',
  ink: '#0f172a',
  sub: '#475569',
  faint: '#94a3b8',
  grid: '#e2e8f0',
  blue: '#2563eb',
  red: '#dc2626',
  green: '#16a34a',
  amber: '#d97706',
  violet: '#7c3aed',
  teal: '#0d9488',
  pink: '#db2777',
} as const;

export function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, Number.isFinite(v) ? v : lo));
}

export function fmt(v: number, digits = 2): string {
  return Number.isFinite(v) ? v.toFixed(digits) : '-';
}

export function ro(key: string, ar: string, en: string, value: number, unit?: string, digits = 2): Readout {
  return { key, label: { ar, en }, value: finite(value), digits, ...(unit ? { unit } : {}) };
}

export interface TextOpts {
  size?: number;
  color?: string;
  align?: CanvasTextAlign;
  weight?: number;
  base?: CanvasTextBaseline;
}

export function label(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, o: TextOpts = {}): void {
  ctx.font = `${o.weight ?? 600} ${o.size ?? 13}px system-ui, Cairo, "Noto Naskh Arabic", sans-serif`;
  ctx.fillStyle = o.color ?? K.ink;
  ctx.textAlign = o.align ?? 'left';
  ctx.textBaseline = o.base ?? 'middle';
  ctx.fillText(s, x, y);
}

export function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Background plus the white rounded card. The title sits on the reading-start side. */
export function card(d: DrawCtx, title?: string): void {
  const { ctx, w, h } = d;
  ctx.fillStyle = K.bg;
  ctx.fillRect(0, 0, w, h);
  ctx.save();
  ctx.shadowColor = 'rgba(15,23,42,0.10)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 3;
  ctx.fillStyle = K.card;
  rr(ctx, 8, 8, w - 16, h - 16, 16);
  ctx.fill();
  ctx.restore();
  if (title) {
    label(ctx, title, d.isAr ? w - 24 : 24, 28, { size: 14, weight: 700, align: d.isAr ? 'right' : 'left' });
  }
}

export function seg(ctx: CanvasRenderingContext2D, pts: number[][], color: string, width = 2, dash: number[] = []): void {
  if (pts.length < 2) return;
  ctx.save();
  ctx.beginPath();
  pts.forEach((p, i) => {
    const x = p[0] ?? 0;
    const y = p[1] ?? 0;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.setLineDash(dash);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.restore();
}

export function dot(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, ring?: string): void {
  ctx.beginPath();
  ctx.arc(x, y, Math.max(0.5, r), 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
  if (ring) {
    ctx.lineWidth = 2;
    ctx.strokeStyle = ring;
    ctx.stroke();
  }
}

export function arrow(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, color: string, width = 2): void {
  seg(ctx, [[x1, y1], [x2, y2]], color, width);
  const a = Math.atan2(y2 - y1, x2 - x1);
  const hs = 4 + width * 2;
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - hs * Math.cos(a - 0.4), y2 - hs * Math.sin(a - 0.4));
  ctx.lineTo(x2 - hs * Math.cos(a + 0.4), y2 - hs * Math.sin(a + 0.4));
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export interface Plot {
  X(v: number): number;
  Y(v: number): number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** A labelled graph box. Box is [left, top, right, bottom] in pixels. */
export function plot(
  ctx: CanvasRenderingContext2D,
  box: [number, number, number, number],
  xr: [number, number],
  yr: [number, number],
  xl: string,
  yl: string,
): Plot {
  const [x0, y0, x1, y1] = box;
  const sx = xr[1] - xr[0] || 1;
  const sy = yr[1] - yr[0] || 1;
  const X = (v: number) => x0 + ((v - xr[0]) / sx) * (x1 - x0);
  const Y = (v: number) => y1 - ((v - yr[0]) / sy) * (y1 - y0);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
  for (let i = 0; i <= 4; i++) {
    const gx = x0 + ((x1 - x0) * i) / 4;
    const gy = y0 + ((y1 - y0) * i) / 4;
    seg(ctx, [[gx, y0], [gx, y1]], K.grid, 1);
    seg(ctx, [[x0, gy], [x1, gy]], K.grid, 1);
  }
  if (yr[0] < 0 && yr[1] > 0) seg(ctx, [[x0, Y(0)], [x1, Y(0)]], K.faint, 1);
  seg(ctx, [[x0, y1], [x1, y1], [x1, y0], [x0, y0], [x0, y1]], K.faint, 1);
  label(ctx, fmt(xr[0], 1), x0, y1 + 14, { size: 11, color: K.sub, align: 'center' });
  label(ctx, fmt(xr[1], 1), x1, y1 + 14, { size: 11, color: K.sub, align: 'center' });
  label(ctx, fmt(yr[1], 1), x0 - 6, y0, { size: 11, color: K.sub, align: 'right' });
  label(ctx, fmt(yr[0], 1), x0 - 6, y1, { size: 11, color: K.sub, align: 'right' });
  label(ctx, xl, (x0 + x1) / 2, y1 + 32, { size: 12, align: 'center' });
  label(ctx, yl, x0 - 6, y0 - 14, { size: 12, align: 'right' });
  return { X, Y, x0, y0, x1, y1 };
}

/** Isometric projection of a 3D point [x, y, z] (y is up). Returns screen pixels. */
export function iso(p: number[], cx: number, cy: number, s: number): [number, number] {
  const x = p[0] ?? 0;
  const y = p[1] ?? 0;
  const z = p[2] ?? 0;
  return [cx + (x - z) * s * 0.866, cy - y * s + (x + z) * s * 0.5];
}

/** Simple perspective projection. The camera sits at distance cam on the z axis and looks toward -z. */
export function persp(p: number[], cx: number, cy: number, f: number, cam: number): [number, number, number] {
  const x = p[0] ?? 0;
  const y = p[1] ?? 0;
  const Z = (p[2] ?? 0) + cam;
  const k = f / Math.max(0.1, Z);
  return [cx + x * k, cy - y * k, Z];
}

/** Approximate colour of visible light for a wavelength in nm. */
export function wavelengthRGB(nm: number): string {
  let r = 0;
  let g = 0;
  let b = 0;
  if (nm >= 380 && nm < 440) {
    r = -(nm - 440) / 60;
    b = 1;
  } else if (nm < 490) {
    g = (nm - 440) / 50;
    b = 1;
  } else if (nm < 510) {
    g = 1;
    b = -(nm - 510) / 20;
  } else if (nm < 580) {
    r = (nm - 510) / 70;
    g = 1;
  } else if (nm < 645) {
    r = 1;
    g = -(nm - 645) / 65;
  } else if (nm <= 780) {
    r = 1;
  } else {
    return K.faint;
  }
  return `rgb(${Math.round(r * 255)},${Math.round(g * 255)},${Math.round(b * 255)})`;
}
