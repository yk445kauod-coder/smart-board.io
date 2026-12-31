import { elementBounds, type Box, type Pt } from '../geometry';
import type { BoardDoc, BoardElement } from '../model';

export type Side = 'top' | 'right' | 'bottom' | 'left';
export type Route = 'straight' | 'orthogonal' | 'curved';
type LineElement = Extract<BoardElement, { kind: 'line' }>;

const DIR: Record<Side, Pt> = {
  top: { x: 0, y: -1 },
  right: { x: 1, y: 0 },
  bottom: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
};

export function centerOf(b: Box): Pt {
  return { x: b.x + b.w / 2, y: b.y + b.h / 2 };
}

export function sidePoint(b: Box, side: Side): Pt {
  switch (side) {
    case 'top':
      return { x: b.x + b.w / 2, y: b.y };
    case 'right':
      return { x: b.x + b.w, y: b.y + b.h / 2 };
    case 'bottom':
      return { x: b.x + b.w / 2, y: b.y + b.h };
    case 'left':
      return { x: b.x, y: b.y + b.h / 2 };
  }
}

/** The pair of sides that face each other, chosen from the centre-to-centre direction. */
export function bestSides(a: Box, b: Box): [Side, Side] {
  const ca = centerOf(a);
  const cb = centerOf(b);
  const dx = cb.x - ca.x;
  const dy = cb.y - ca.y;
  if (Math.abs(dx) >= Math.abs(dy)) return dx >= 0 ? ['right', 'left'] : ['left', 'right'];
  return dy >= 0 ? ['bottom', 'top'] : ['top', 'bottom'];
}

/** Polyline from box a to box b. Straight is 2 points, orthogonal is 4, curved is 25 samples. */
export function routeBetween(a: Box, b: Box, route: Route, sides?: [Side, Side]): Pt[] {
  const [sa, sb] = sides ?? bestSides(a, b);
  const p = sidePoint(a, sa);
  const q = sidePoint(b, sb);
  if (route === 'straight') return [p, q];
  if (route === 'orthogonal') {
    if (sa === 'left' || sa === 'right') {
      const mx = (p.x + q.x) / 2;
      return [p, { x: mx, y: p.y }, { x: mx, y: q.y }, q];
    }
    const my = (p.y + q.y) / 2;
    return [p, { x: p.x, y: my }, { x: q.x, y: my }, q];
  }
  const reach = Math.max(32, Math.hypot(q.x - p.x, q.y - p.y) * 0.4);
  const d1 = DIR[sa];
  const d2 = DIR[sb];
  const c1 = { x: p.x + d1.x * reach, y: p.y + d1.y * reach };
  const c2 = { x: q.x + d2.x * reach, y: q.y + d2.y * reach };
  const out: Pt[] = [];
  for (let i = 0; i <= 24; i += 1) {
    const t = i / 24;
    const m = 1 - t;
    out.push({
      x: m * m * m * p.x + 3 * m * m * t * c1.x + 3 * m * t * t * c2.x + t * t * t * q.x,
      y: m * m * m * p.y + 3 * m * m * t * c1.y + 3 * m * t * t * c2.y + t * t * t * q.y,
    });
  }
  return out;
}

function pointBox(x: number, y: number): Box {
  return { x, y, w: 0, h: 0 };
}

/** The polyline a connector line should be drawn with, following bound elements. */
export function resolveConnector(doc: BoardDoc, line: LineElement): Pt[] {
  const a = line.fromId ? doc.elements.find((e) => e.id === line.fromId) : undefined;
  const b = line.toId ? doc.elements.find((e) => e.id === line.toId) : undefined;
  const boxA = a ? elementBounds(a) : pointBox(line.x1, line.y1);
  const boxB = b ? elementBounds(b) : pointBox(line.x2, line.y2);
  return routeBetween(boxA, boxB, line.route ?? 'straight');
}

/**
 * Keeps bound connectors attached: endpoints follow their elements. A connector whose
 * element was deleted loses its binding and keeps its last position. Returns the same
 * doc object when nothing changed.
 */
export function rebindConnectors(doc: BoardDoc): BoardDoc {
  const byId = new Map(doc.elements.map((e) => [e.id, e] as const));
  let changed = false;
  const elements = doc.elements.map((el): BoardElement => {
    if (el.kind !== 'line' || (!el.fromId && !el.toId)) return el;
    const a = el.fromId ? byId.get(el.fromId) : undefined;
    const b = el.toId ? byId.get(el.toId) : undefined;
    if ((el.fromId && !a) || (el.toId && !b)) {
      changed = true;
      const copy: LineElement = { ...el };
      delete copy.fromId;
      delete copy.toId;
      return copy;
    }
    const pts = routeBetween(
      a ? elementBounds(a) : pointBox(el.x1, el.y1),
      b ? elementBounds(b) : pointBox(el.x2, el.y2),
      el.route ?? 'straight',
    );
    const first = pts[0];
    const last = pts[pts.length - 1];
    if (!first || !last) return el;
    if (first.x === el.x1 && first.y === el.y1 && last.x === el.x2 && last.y === el.y2) return el;
    changed = true;
    return { ...el, x1: first.x, y1: first.y, x2: last.x, y2: last.y };
  });
  return changed ? { ...doc, elements } : doc;
}
