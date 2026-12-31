import { distanceToSegment, type Box, type Pt } from '../geometry';

export type Recognized =
  | { kind: 'line'; a: Pt; b: Pt }
  | { kind: 'rect' | 'ellipse' | 'triangle'; box: Box };

const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);

export function boundsOf(points: Pt[]): Box {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of points) {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  }
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
}

/** Ramer-Douglas-Peucker simplification. Keeps the first and last points. */
export function simplifyPath(points: Pt[], epsilon: number): Pt[] {
  if (points.length < 3) return points.slice();
  const first = points[0];
  const last = points[points.length - 1];
  if (!first || !last) return points.slice();
  let maxD = 0;
  let index = 0;
  for (let i = 1; i < points.length - 1; i += 1) {
    const p = points[i];
    if (!p) continue;
    const d = distanceToSegment(p, first, last);
    if (d > maxD) {
      maxD = d;
      index = i;
    }
  }
  if (maxD <= epsilon) return [first, last];
  const left = simplifyPath(points.slice(0, index + 1), epsilon);
  const right = simplifyPath(points.slice(index), epsilon);
  return [...left.slice(0, -1), ...right];
}

function maxDeviation(points: Pt[], a: Pt, b: Pt): number {
  let max = 0;
  for (const p of points) max = Math.max(max, distanceToSegment(p, a, b));
  return max;
}

/** True when every point sits near one of the box edges (a rectangle outline). */
function rectFit(points: Pt[], box: Box): boolean {
  const tol = Math.max(4, Math.min(box.w, box.h) * 0.1);
  const x0 = box.x;
  const x1 = box.x + box.w;
  const y0 = box.y;
  const y1 = box.y + box.h;
  return points.every((p) => {
    if (p.x < x0 - tol || p.x > x1 + tol || p.y < y0 - tol || p.y > y1 + tol) return false;
    const edge = Math.min(Math.abs(p.x - x0), Math.abs(p.x - x1), Math.abs(p.y - y0), Math.abs(p.y - y1));
    return edge <= tol;
  });
}

/** Mean relative deviation from an ellipse inscribed in the box (0 is a perfect fit). */
function ellipseDeviation(points: Pt[], box: Box): number {
  const rx = box.w / 2;
  const ry = box.h / 2;
  if (rx <= 0 || ry <= 0) return Infinity;
  const cx = box.x + rx;
  const cy = box.y + ry;
  let sum = 0;
  for (const p of points) {
    const r = Math.sqrt(((p.x - cx) / rx) ** 2 + ((p.y - cy) / ry) ** 2);
    sum += Math.abs(r - 1);
  }
  return sum / points.length;
}

/**
 * Turns a rough hand stroke into a clean shape when it clearly is one. Returns null for
 * scribbles so the stroke stays as drawn.
 */
export function recognizeStroke(points: Pt[]): Recognized | null {
  if (points.length < 4) return null;
  const box = boundsOf(points);
  const diag = Math.hypot(box.w, box.h);
  if (diag < 40) return null;
  const first = points[0];
  const last = points[points.length - 1];
  if (!first || !last) return null;
  let pathLen = 0;
  for (let i = 1; i < points.length; i += 1) {
    const a = points[i - 1];
    const b = points[i];
    if (a && b) pathLen += dist(a, b);
  }
  const chord = dist(first, last);
  if (maxDeviation(points, first, last) <= diag * 0.04 && chord >= pathLen * 0.9) {
    return { kind: 'line', a: first, b: last };
  }
  if (chord > diag * 0.2) return null;
  if (rectFit(points, box)) return { kind: 'rect', box };
  if (ellipseDeviation(points, box) <= 0.1) return { kind: 'ellipse', box };
  const corners = simplifyPath(points, diag * 0.08).length - 1;
  if (corners === 3) return { kind: 'triangle', box };
  return null;
}
