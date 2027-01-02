import type { Box } from '../geometry';

export interface Guide {
  axis: 'x' | 'y';
  at: number;
}

export interface SnapResult {
  dx: number;
  dy: number;
  guides: Guide[];
}

function edges(b: Box, axis: 'x' | 'y'): number[] {
  return axis === 'x' ? [b.x, b.x + b.w / 2, b.x + b.w] : [b.y, b.y + b.h / 2, b.y + b.h];
}

function bestDelta(moving: number[], targets: number[], threshold: number): number | null {
  let best: number | null = null;
  for (const t of targets) {
    for (const m of moving) {
      const diff = t - m;
      if (Math.abs(diff) <= threshold && (best === null || Math.abs(diff) < Math.abs(best))) best = diff;
    }
  }
  return best;
}

/**
 * Snaps a moving box to the left, centre or right edges (and top, middle, bottom) of
 * the other boxes when they are within the threshold. Returns the correction and the
 * guide lines to draw where edges now line up.
 */
export function snapBox(moving: Box, others: Box[], threshold = 6): SnapResult {
  const tx = others.flatMap((b) => edges(b, 'x'));
  const ty = others.flatMap((b) => edges(b, 'y'));
  const dx = bestDelta(edges(moving, 'x'), tx, threshold) ?? 0;
  const dy = bestDelta(edges(moving, 'y'), ty, threshold) ?? 0;
  const placed: Box = { ...moving, x: moving.x + dx, y: moving.y + dy };
  const guides: Guide[] = [];
  for (const axis of ['x', 'y'] as const) {
    const targets = axis === 'x' ? tx : ty;
    for (const v of edges(placed, axis)) {
      const hit = targets.some((t) => Math.abs(t - v) < 0.5);
      if (hit && !guides.some((g) => g.axis === axis && Math.abs(g.at - v) < 0.5)) guides.push({ axis, at: v });
    }
  }
  return { dx, dy, guides };
}

export function snapToGrid(value: number, step: number): number {
  if (step <= 0) return value;
  return Math.round(value / step) * step;
}
