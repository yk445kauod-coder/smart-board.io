/**
 * Connector attachment. Connectors are normal board edges, so they follow nodes when
 * the member drags them. Each end snaps to the side of its box that faces the other end.
 */
import type { Rect } from '../layout';
import type { Side } from './types';

export const SIDES: readonly Side[] = ['top', 'right', 'bottom', 'left'];

export interface Point {
  x: number;
  y: number;
}

/** Midpoint of one side of a box. */
export function anchorPoint(r: Rect, side: Side): Point {
  switch (side) {
    case 'top': return { x: r.x + r.w / 2, y: r.y };
    case 'bottom': return { x: r.x + r.w / 2, y: r.y + r.h };
    case 'left': return { x: r.x, y: r.y + r.h / 2 };
    case 'right': return { x: r.x + r.w, y: r.y + r.h / 2 };
  }
}

/**
 * Picks the sides to attach to: the dominant direction between the two centres decides.
 * Left to right (or right to left) uses the horizontal sides; otherwise the vertical ones.
 */
export function chooseSides(from: Rect, to: Rect): { sourceSide: Side; targetSide: Side } {
  const dx = to.x + to.w / 2 - (from.x + from.w / 2);
  const dy = to.y + to.h / 2 - (from.y + from.h / 2);
  if (Math.abs(dx) >= Math.abs(dy)) {
    return dx >= 0 ? { sourceSide: 'right', targetSide: 'left' } : { sourceSide: 'left', targetSide: 'right' };
  }
  return dy >= 0 ? { sourceSide: 'bottom', targetSide: 'top' } : { sourceSide: 'top', targetSide: 'bottom' };
}

/** Handle ids on a canvas node. Output handles are "out-<side>", input handles are "in-<side>". */
export const handleIdFor = (kind: 'out' | 'in', side: Side): string => `${kind}-${side}`;

export function attachEdge(from: Rect, to: Rect): { sourceHandle: string; targetHandle: string; sourceSide: Side; targetSide: Side } {
  const { sourceSide, targetSide } = chooseSides(from, to);
  return {
    sourceHandle: handleIdFor('out', sourceSide),
    targetHandle: handleIdFor('in', targetSide),
    sourceSide,
    targetSide,
  };
}

/** Reads a side back from a handle id, or null when it is not one of ours. */
export function sideFromHandle(id: string | null | undefined): Side | null {
  const m = typeof id === 'string' ? /^(?:out|in)-(top|right|bottom|left)$/.exec(id) : null;
  return m ? (m[1] as Side) : null;
}

/** Bounding box of two points, used as the build target for a connector. */
export function spanRect(a: Point, b: Point): Rect {
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return { x, y, w: Math.max(1, Math.abs(a.x - b.x)), h: Math.max(1, Math.abs(a.y - b.y)) };
}
