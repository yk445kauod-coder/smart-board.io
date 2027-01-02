/**
 * Outline to mesh for r3Dfr. Any 2D outline (shape, drawn stroke, text box, image box) becomes a bevelled slab:
 * front and back caps, rounded edges, flat faces along the outline. Output is in model units: centred on the
 * origin, longest side = 1, extruded along z. Pure TypeScript: runs in a Web Worker and in Node tests.
 */
import type { MeshData } from '../model3d/geom';

export type Pt = [number, number];

export const MAX_OUTLINE_POINTS = 160;
/** Segments in each rounded edge. */
export const BEVEL_STEPS = 3;
const ARC_SEGMENTS = 6;
const EPS = 1e-12;

const samePoint = (a: Pt, b: Pt): boolean => Math.abs(a[0] - b[0]) < 1e-9 && Math.abs(a[1] - b[1]) < 1e-9;

/** Drops non-finite points and repeated neighbours, and keeps at most MAX_OUTLINE_POINTS. */
export function cleanOutline(points: Pt[]): Pt[] {
  const out: Pt[] = [];
  for (const p of points) {
    if (!Number.isFinite(p[0]) || !Number.isFinite(p[1])) continue;
    const last = out[out.length - 1];
    if (last && samePoint(last, p)) continue;
    out.push([p[0], p[1]]);
  }
  while (out.length > 1 && samePoint(out[0]!, out[out.length - 1]!)) out.pop();
  if (out.length <= MAX_OUTLINE_POINTS) return out;
  const step = out.length / MAX_OUTLINE_POINTS;
  const res: Pt[] = [];
  for (let i = 0; i < MAX_OUTLINE_POINTS; i++) res.push(out[Math.floor(i * step)]!);
  return res;
}

export function rectOutline(w: number, h: number, radius = 0): Pt[] {
  const r = Math.max(0, Math.min(radius, w / 2, h / 2));
  const hx = w / 2 - r;
  const hy = h / 2 - r;
  const corners: [number, number, number][] = [
    [hx, -hy, -Math.PI / 2],
    [hx, hy, 0],
    [-hx, hy, Math.PI / 2],
    [-hx, -hy, Math.PI],
  ];
  const pts: Pt[] = [];
  for (const [cx, cy, a0] of corners) {
    for (let s = 0; s <= ARC_SEGMENTS; s++) {
      const a = a0 + (Math.PI / 2) * (s / ARC_SEGMENTS);
      pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
    }
  }
  return cleanOutline(pts);
}

export function ellipseOutline(w: number, h: number, seg = 48): Pt[] {
  const pts: Pt[] = [];
  for (let i = 0; i < seg; i++) {
    const a = (Math.PI * 2 * i) / seg;
    pts.push([(w / 2) * Math.cos(a), (h / 2) * Math.sin(a)]);
  }
  return pts;
}

/** Counter-clockwise convex hull (y up). Used for open drawn strokes, so the outline never crosses itself. */
export function convexHull(points: Pt[]): Pt[] {
  const p = points.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const lower: Pt[] = [];
  for (const q of p) {
    while (lower.length >= 2 && cross(lower[lower.length - 2]!, lower[lower.length - 1]!, q) <= EPS) lower.pop();
    lower.push(q);
  }
  const upper: Pt[] = [];
  for (let i = p.length - 1; i >= 0; i--) {
    const q = p[i]!;
    while (upper.length >= 2 && cross(upper[upper.length - 2]!, upper[upper.length - 1]!, q) <= EPS) upper.pop();
    upper.push(q);
  }
  lower.pop();
  upper.pop();
  return cleanOutline(lower.concat(upper));
}

/** Signed area (shoelace). Positive when the outline runs counter-clockwise. */
export function signedArea(pts: Pt[]): number {
  let s = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i]!;
    const b = pts[(i + 1) % pts.length]!;
    s += a[0] * b[1] - b[0] * a[1];
  }
  return s / 2;
}

/** Cross product of (b - a) and (c - a): positive for a left turn. */
function cross(a: Pt, b: Pt, c: Pt): number {
  return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
}

function insideTri(p: Pt, a: Pt, b: Pt, c: Pt): boolean {
  const d1 = cross(a, b, p);
  const d2 = cross(b, c, p);
  const d3 = cross(c, a, p);
  const neg = d1 < -EPS || d2 < -EPS || d3 < -EPS;
  const pos = d1 > EPS || d2 > EPS || d3 > EPS;
  return !(neg && pos);
}

/** Ear clipping. Returns flat triangle indices into pts. Falls back to a fan if the outline is degenerate. */
export function triangulate(pts: Pt[]): number[] {
  const order: number[] = pts.map((_, i) => i);
  if (signedArea(pts) < 0) order.reverse();
  const out: number[] = [];
  let guard = 0;
  while (order.length > 3) {
    let clipped = false;
    for (let i = 0; i < order.length && !clipped; i++) {
      const a = order[(i - 1 + order.length) % order.length]!;
      const b = order[i]!;
      const c = order[(i + 1) % order.length]!;
      if (cross(pts[a]!, pts[b]!, pts[c]!) <= EPS) continue;
      const blocked = order.some((p) => p !== a && p !== b && p !== c && insideTri(pts[p]!, pts[a]!, pts[b]!, pts[c]!));
      if (blocked) continue;
      out.push(a, b, c);
      order.splice(i, 1);
      clipped = true;
    }
    if (!clipped || ++guard > pts.length * pts.length) break;
  }
  if (order.length === 3) {
    out.push(order[0]!, order[1]!, order[2]!);
  } else {
    for (let k = 1; k + 1 < order.length; k++) out.push(order[0]!, order[k]!, order[k + 1]!);
  }
  return out;
}

export interface ExtrudeOptions {
  /** Thickness in model units. */
  depth: number;
  /** Radius of the rounded edge in model units. */
  bevel: number;
}

/**
 * Extrudes a closed outline. Rings run from the front cap, round the edge, straight down the wall and back to
 * the back cap; quads join neighbouring rings. Normals are per vertex, so the rounded edge shades smoothly.
 */
export function extrudeOutline(outline: Pt[], opts: ExtrudeOptions): MeshData {
  let pts = cleanOutline(outline);
  if (pts.length < 3) pts = rectOutline(1, 1);
  if (signedArea(pts) < 0) pts = pts.slice().reverse();
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const [x, y] of pts) {
    x0 = Math.min(x0, x);
    y0 = Math.min(y0, y);
    x1 = Math.max(x1, x);
    y1 = Math.max(y1, y);
  }
  const size = Math.max(x1 - x0, y1 - y0) || 1;
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  const P: Pt[] = pts.map(([x, y]): Pt => [(x - cx) / size, (y - cy) / size]);
  const depth = Math.min(0.8, Math.max(0.01, opts.depth));
  const bevel = Math.min(Math.max(0, opts.bevel), depth * 0.45, 0.1);
  const n = P.length;

  const edgeN: Pt[] = P.map((a, i): Pt => {
    const b = P[(i + 1) % n]!;
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len = Math.hypot(dx, dy) || 1;
    return [dy / len, -dx / len];
  });
  const vertN: Pt[] = P.map((_, i): Pt => {
    const e0 = edgeN[(i - 1 + n) % n]!;
    const e1 = edgeN[i]!;
    const x = e0[0] + e1[0];
    const y = e0[1] + e1[1];
    const len = Math.hypot(x, y) || 1;
    return [x / len, y / len];
  });
  const inward: Pt[] = P.map(([x, y]): Pt => {
    const len = Math.hypot(x, y) || 1;
    return [-x / len, -y / len];
  });

  const zc = depth / 2 - bevel;
  type Ring = { z: number; inset: number; nxy: number; nz: number };
  const rings: Ring[] = [];
  const ring = (k: number, sign: 1 | -1): Ring => {
    const a = (Math.PI / 2) * (k / BEVEL_STEPS);
    return { z: sign * (zc + bevel * Math.sin(a)), inset: bevel * (1 - Math.cos(a)), nxy: Math.cos(a), nz: sign * Math.sin(a) };
  };
  for (let k = BEVEL_STEPS; k >= 0; k--) rings.push(ring(k, 1));
  for (let k = 0; k <= BEVEL_STEPS; k++) rings.push(ring(k, -1));

  const mesh: MeshData = { pos: [], nrm: [], idx: [] };
  const base: number[] = [];
  for (const r of rings) {
    base.push(mesh.pos.length / 3);
    for (let i = 0; i < n; i++) {
      const p = P[i]!;
      const inw = inward[i]!;
      const vn = vertN[i]!;
      mesh.pos.push(p[0] + inw[0] * r.inset, p[1] + inw[1] * r.inset, r.z);
      mesh.nrm.push(vn[0] * r.nxy, vn[1] * r.nxy, r.nz);
    }
  }
  for (let r = 0; r + 1 < rings.length; r++) {
    const a0 = base[r]!;
    const a1 = base[r + 1]!;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      mesh.idx.push(a0 + i, a0 + j, a1 + j, a0 + i, a1 + j, a1 + i);
    }
  }
  const caps = triangulate(P);
  const front = base[0]!;
  const back = base[base.length - 1]!;
  for (let t = 0; t + 2 < caps.length; t += 3) {
    mesh.idx.push(front + caps[t]!, front + caps[t + 1]!, front + caps[t + 2]!);
    mesh.idx.push(back + caps[t + 2]!, back + caps[t + 1]!, back + caps[t]!);
  }
  return mesh;
}
