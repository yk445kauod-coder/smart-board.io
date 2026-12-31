import type { Box } from '../geometry';

export type AlignMode = 'left' | 'centerX' | 'right' | 'top' | 'centerY' | 'bottom';

export interface Delta {
  dx: number;
  dy: number;
}

export interface AlignItem {
  id: string;
  box: Box;
}

/** Moves every item so it lines up with the selection's outer edge or centre line. */
export function alignDeltas(items: AlignItem[], mode: AlignMode): Map<string, Delta> {
  const out = new Map<string, Delta>();
  if (items.length === 0) return out;
  const minX = Math.min(...items.map((i) => i.box.x));
  const maxX = Math.max(...items.map((i) => i.box.x + i.box.w));
  const minY = Math.min(...items.map((i) => i.box.y));
  const maxY = Math.max(...items.map((i) => i.box.y + i.box.h));
  for (const item of items) {
    const b = item.box;
    let dx = 0;
    let dy = 0;
    switch (mode) {
      case 'left':
        dx = minX - b.x;
        break;
      case 'right':
        dx = maxX - (b.x + b.w);
        break;
      case 'centerX':
        dx = (minX + maxX) / 2 - (b.x + b.w / 2);
        break;
      case 'top':
        dy = minY - b.y;
        break;
      case 'bottom':
        dy = maxY - (b.y + b.h);
        break;
      case 'centerY':
        dy = (minY + maxY) / 2 - (b.y + b.h / 2);
        break;
    }
    out.set(item.id, { dx, dy });
  }
  return out;
}

/** Spreads three or more items so the gaps between them are equal. The outer two stay put. */
export function distributeDeltas(items: AlignItem[], axis: 'x' | 'y'): Map<string, Delta> {
  const out = new Map<string, Delta>();
  if (items.length < 3) return out;
  const pos = (i: AlignItem) => (axis === 'x' ? i.box.x : i.box.y);
  const size = (i: AlignItem) => (axis === 'x' ? i.box.w : i.box.h);
  const sorted = [...items].sort((a, b) => pos(a) - pos(b));
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  if (!first || !last) return out;
  const start = pos(first);
  const end = pos(last) + size(last);
  const total = sorted.reduce((sum, i) => sum + size(i), 0);
  const gap = (end - start - total) / (sorted.length - 1);
  let cursor = start;
  for (const item of sorted) {
    const d = cursor - pos(item);
    out.set(item.id, axis === 'x' ? { dx: d, dy: 0 } : { dx: 0, dy: d });
    cursor += size(item) + gap;
  }
  return out;
}
