import type { DrawCtx } from '../../types';
import { K, clamp, label, plot, rr, type Plot } from '../b/kit';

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

/* ---- Text and layout helpers: measured, kept inside the card, no collisions ---- */

export interface Rect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

const FONT_FAMILY = 'system-ui, Cairo, "Noto Naskh Arabic", sans-serif';

/** Width in pixels of s at a given size and weight. */
export function textWidth(ctx: CanvasRenderingContext2D, s: string, size: number, weight = 600): number {
  ctx.font = `${weight} ${size}px ${FONT_FAMILY}`;
  return ctx.measureText(s).width;
}

export function overlaps(a: Rect, b: Rect, gap = 3): boolean {
  return a.x0 < b.x1 + gap && b.x0 < a.x1 + gap && a.y0 < b.y1 + gap && b.y0 < a.y1 + gap;
}

export interface TextSpec {
  size?: number;
  weight?: number;
  color?: string;
  align?: 'left' | 'center' | 'right';
  /** Widest the text may be. The font shrinks (down to minSize) to fit. */
  maxW?: number;
  minSize?: number;
  /** Draw at the asked place (kept inside the card) without moving it or reserving space, e.g. text on a shape. */
  fixed?: boolean;
}

/**
 * Collision-free captions inside one card. Each caption is measured, shrunk to fit maxW,
 * clamped inside the bounds, and moved up or down past anything already placed
 * (shapes marked with reserve(), or earlier captions). misses counts captions that had
 * no free slot, so a render can be checked for them.
 */
export class Layout {
  misses = 0;
  private taken: Rect[] = [];

  constructor(readonly ctx: CanvasRenderingContext2D, readonly bounds: Rect) {}

  reserve(r: Rect): void {
    this.taken.push(r);
  }

  text(s: string, x: number, y: number, o: TextSpec = {}): Rect {
    const ctx = this.ctx;
    const weight = o.weight ?? 600;
    const maxW = Math.min(o.maxW ?? Infinity, this.bounds.x1 - this.bounds.x0);
    const minSize = o.minSize ?? 9;
    let size = o.size ?? 13;
    while (size > minSize && textWidth(ctx, s, size, weight) > maxW) size -= 1;
    const tw = Math.min(textWidth(ctx, s, size, weight), maxW);
    const th = size * 1.25;
    const align = o.align ?? 'left';
    const want = align === 'center' ? x - tw / 2 : align === 'right' ? x - tw : x;
    const left = clamp(want, this.bounds.x0, this.bounds.x1 - tw);
    const rectAt = (cy: number): Rect => ({ x0: left, y0: cy - th / 2, x1: left + tw, y1: cy + th / 2 });
    const fits = (r: Rect): boolean =>
      r.y0 >= this.bounds.y0 && r.y1 <= this.bounds.y1 && !this.taken.some((t) => overlaps(t, r));
    let cy = clamp(y, this.bounds.y0 + th / 2, this.bounds.y1 - th / 2);
    if (!o.fixed && !fits(rectAt(cy))) {
      let found = false;
      for (let k = 1; !found && k <= 40; k++) {
        const down = y + k * (th + 3);
        const up = y - k * (th + 3);
        if (fits(rectAt(down))) {
          cy = down;
          found = true;
        } else if (fits(rectAt(up))) {
          cy = up;
          found = true;
        }
      }
      if (!found) this.misses++;
    }
    const r = rectAt(cy);
    ctx.save();
    ctx.font = `${weight} ${size}px ${FONT_FAMILY}`;
    ctx.fillStyle = o.color ?? K.ink;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(s, left, cy);
    ctx.restore();
    if (!o.fixed) this.taken.push(r);
    return r;
  }
}

/** Layout for the body of a card: below the title, inside the card edges. */
export function cardLayout(d: DrawCtx): Layout {
  return new Layout(d.ctx, { x0: 16, y0: 40, x1: d.w - 16, y1: d.h - 12 });
}

/** A graph box whose y-axis title is placed by the layout, so it never runs off the card. */
export function plotIn(
  L: Layout,
  box: [number, number, number, number],
  xr: [number, number],
  yr: [number, number],
  xl: string,
  yl: string,
): Plot {
  L.text(yl, L.bounds.x0, box[1] - 18, { size: 12 });
  const pl = plot(L.ctx, box, xr, yr, xl, '');
  L.reserve({ x0: box[0] - 34, y0: box[1] - 4, x1: box[2] + 4, y1: box[3] + 44 });
  return pl;
}
