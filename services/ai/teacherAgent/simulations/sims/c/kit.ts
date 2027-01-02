import type { DrawCtx } from '../../types';
import { K, label, rr } from '../b/kit';

export * from '../b/kit';

/** Colours for chemical elements (CPK-like, readable on white). */
const CPK: Record<string, string> = {
  H: '#e2e8f0', C: '#334155', N: '#2563eb', O: '#dc2626', F: '#65a30d', Na: '#7c3aed',
  Cl: '#16a34a', Mg: '#059669', Al: '#64748b', Si: '#92400e', P: '#ea580c', S: '#ca8a04',
  K: '#9333ea', Ca: '#0891b2', Li: '#be185d', Be: '#4d7c0f', B: '#b45309', Ne: '#f472b6',
  Ar: '#0e7490', He: '#facc15',
};

export function cpk(sym: string): string {
  return CPK[sym] ?? K.teal;
}

/** A round atom with its symbol inside. */
export function atom(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, sym: string, fill?: string): void {
  const c = fill ?? cpk(sym);
  ctx.beginPath();
  ctx.arc(x, y, Math.max(3, r), 0, Math.PI * 2);
  ctx.fillStyle = c;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(15,23,42,0.30)';
  ctx.stroke();
  const light = sym === 'H' || sym === 'F' || sym === 'Ne' || sym === 'He';
  label(ctx, sym, x, y + 0.5, { size: Math.max(9, Math.round(r * 0.85)), color: light ? K.ink : '#ffffff', align: 'center' });
}

/** A beaker outline with liquid up to level (0..1). */
export function beaker(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, level: number, color: string): void {
  const lv = Math.min(1, Math.max(0, level));
  ctx.save();
  ctx.fillStyle = 'rgba(148,163,184,0.10)';
  ctx.fillRect(x, y, w, h);
  if (lv > 0) {
    ctx.globalAlpha = 0.6;
    ctx.fillStyle = color;
    ctx.fillRect(x + 2, y + h - lv * h, w - 4, lv * h - 2);
    ctx.globalAlpha = 1;
  }
  ctx.strokeStyle = K.sub;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x, y + h);
  ctx.lineTo(x + w, y + h);
  ctx.lineTo(x + w, y);
  ctx.stroke();
  ctx.restore();
}

/** A horizontal meter with a track and a fill. frac is 0..1. */
export function meter(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, frac: number, color: string): void {
  const f = Math.min(1, Math.max(0, Number.isFinite(frac) ? frac : 0));
  ctx.save();
  ctx.fillStyle = K.grid;
  rr(ctx, x, y, w, h, h / 2);
  ctx.fill();
  if (f > 0) {
    ctx.fillStyle = color;
    rr(ctx, x, y, Math.max(h, w * f), h, h / 2);
    ctx.fill();
  }
  ctx.restore();
}

/** A rounded tag with white text. */
export function pill(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, color: string): void {
  ctx.font = '700 12px system-ui, Cairo, "Noto Naskh Arabic", sans-serif';
  const tw = ctx.measureText(s).width;
  ctx.save();
  ctx.fillStyle = color;
  rr(ctx, x - tw / 2 - 9, y - 11, tw + 18, 22, 11);
  ctx.fill();
  ctx.restore();
  label(ctx, s, x, y, { size: 12, weight: 700, color: '#ffffff', align: 'center' });
}

/** Short bilingual pick for the draw code. */
export function pick(d: DrawCtx): (ar: string, en: string) => string {
  return (ar, en) => (d.isAr ? ar : en);
}

/** A vertical jar filled to frac (0..1) with colour. */
export function jar(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, frac: number, color: string): void {
  ctx.fillStyle = K.grid;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = color;
  ctx.fillRect(x, y + h * (1 - Math.max(0, Math.min(1, frac))), w, h * Math.max(0, Math.min(1, frac)));
  ctx.strokeStyle = K.sub;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(x, y, w, h);
}
