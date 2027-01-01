import { describe, expect, it } from 'vitest';
import { convexHull, cleanOutline, extrudeOutline, rectOutline, triangulate, signedArea, Pt } from '../../services/ai/teacherAgent/r3dfr/mesh';

function triArea(pts: Pt[], idx: number[]): number {
  let total = 0;
  for (let t = 0; t + 2 < idx.length; t += 3) {
    const a = pts[idx[t]!]!;
    const b = pts[idx[t + 1]!]!;
    const c = pts[idx[t + 2]!]!;
    total += Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / 2;
  }
  return total;
}

describe('r3Dfr outline and triangulation', () => {
  it('triangulates a square into two triangles that cover its area', () => {
    const sq: Pt[] = [[0, 0], [1, 0], [1, 1], [0, 1]];
    const idx = triangulate(sq);
    expect(idx.length).toBe(6);
    expect(triArea(sq, idx)).toBeCloseTo(1, 9);
  });

  it('triangulates a concave L shape without losing area', () => {
    const l: Pt[] = [[0, 0], [3, 0], [3, 1], [1, 1], [1, 3], [0, 3]];
    const idx = triangulate(l);
    expect(idx.length / 3).toBe(4);
    expect(triArea(l, idx)).toBeCloseTo(5, 9);
  });

  it('drops non-finite points and repeated neighbours', () => {
    const out = cleanOutline([[0, 0], [0, 0], [Number.NaN, 1], [1, 0], [1, 1], [0, 0]]);
    expect(out).toEqual([[0, 0], [1, 0], [1, 1]]);
  });

  it('hull of a square with inner points is the four corners, counter-clockwise', () => {
    const hull = convexHull([[0, 0], [2, 0], [2, 2], [0, 2], [1, 1], [0.5, 1.5]]);
    expect(hull.length).toBe(4);
    expect(signedArea(hull)).toBeGreaterThan(0);
  });

  it('rounded rectangle stays inside its bounds', () => {
    const r = rectOutline(4, 2, 0.5);
    expect(Math.max(...r.map((p) => Math.abs(p[0])))).toBeCloseTo(2, 9);
    expect(Math.max(...r.map((p) => Math.abs(p[1])))).toBeCloseTo(1, 9);
  });
});

describe('r3Dfr extrusion', () => {
  const mesh = extrudeOutline(rectOutline(3, 2, 0.4), { depth: 0.2, bevel: 0.03 });

  it('has valid indices and unit normals', () => {
    const count = mesh.pos.length / 3;
    expect(mesh.nrm.length).toBe(mesh.pos.length);
    expect(mesh.idx.every((i) => i >= 0 && i < count)).toBe(true);
    expect(mesh.idx.length % 3).toBe(0);
    for (let v = 0; v < count; v++) {
      const len = Math.hypot(mesh.nrm[v * 3]!, mesh.nrm[v * 3 + 1]!, mesh.nrm[v * 3 + 2]!);
      expect(len).toBeCloseTo(1, 6);
    }
  });

  it('is centred, fits the longest side to 1, and has the requested thickness', () => {
    const xs = mesh.pos.filter((_, i) => i % 3 === 0);
    const ys = mesh.pos.filter((_, i) => i % 3 === 1);
    const zs = mesh.pos.filter((_, i) => i % 3 === 2);
    expect(Math.max(...xs)).toBeCloseTo(0.5, 6);
    expect(Math.min(...xs)).toBeCloseTo(-0.5, 6);
    expect(Math.max(...ys)).toBeLessThanOrEqual(0.5 * (2 / 3) + 1e-9);
    expect(Math.max(...zs) - Math.min(...zs)).toBeCloseTo(0.2, 6);
  });

  it('falls back to a plain box for an empty outline', () => {
    const m = extrudeOutline([], { depth: 0.1, bevel: 0 });
    expect(m.idx.length).toBeGreaterThan(0);
  });
});
