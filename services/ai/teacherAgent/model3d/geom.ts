/**
 * Small affine-matrix and mesh toolkit for the pseudo-3D model engine.
 * No dependencies, no DOM: it runs unchanged in a Web Worker and in Node tests.
 */

export type Vec3 = [number, number, number];

/** Affine 4x4 matrix stored row-major (16 numbers). */
export type Mat4 = readonly number[];

/** Triangle mesh in local space. Every vertex carries a normal; flat faces repeat theirs. */
export interface MeshData {
  pos: number[];
  nrm: number[];
  idx: number[];
  /** Optional per-vertex colour (0..1 rgb) that multiplies the object colour. */
  col?: number[];
}

export interface SceneObject {
  /** Part id: used for labels, highlights and hover boxes. */
  part: string;
  color: Vec3;
  mesh: MeshData;
  /** Local to world. */
  m: Mat4;
  /** Unlit parts (suns, glowing parts) keep their colour. */
  emissive: boolean;
  /** Optional highlight for this object (r3Dfr materials). Defaults to the model's own. */
  gloss?: Gloss;
}

/** Specular highlight: strength and sharpness (higher exponent = smaller highlight). */
export interface Gloss {
  amount: number;
  exp: number;
}

export interface Scene {
  objects: SceneObject[];
  /** Centre of the model in world space; the turntable orbits it. */
  center: Vec3;
  /** Radius that encloses the whole model, including its animation travel. Fixed per model so scale never jumps between frames. */
  radius: number;
  /** Height of the floor the soft shadow lies on. */
  ground: number;
  shadow: boolean;
}

export const IDENTITY: Mat4 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

export function mul(a: Mat4, b: Mat4): Mat4 {
  const out: number[] = new Array<number>(16).fill(0);
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      let s = 0;
      for (let k = 0; k < 4; k++) s += (a[r * 4 + k] ?? 0) * (b[k * 4 + c] ?? 0);
      out[r * 4 + c] = s;
    }
  }
  return out;
}

export const translation = (x: number, y: number, z: number): Mat4 => [1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, z, 0, 0, 0, 1];
export const scaling = (x: number, y: number, z: number): Mat4 => [x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1];

export function rotX(a: number): Mat4 {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [1, 0, 0, 0, 0, c, -s, 0, 0, s, c, 0, 0, 0, 0, 1];
}

export function rotY(a: number): Mat4 {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0, 0, 0, 0, 1];
}

export function rotZ(a: number): Mat4 {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [c, -s, 0, 0, s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
}

export function applyPoint(m: Mat4, x: number, y: number, z: number): Vec3 {
  return [
    m[0]! * x + m[1]! * y + m[2]! * z + m[3]!,
    m[4]! * x + m[5]! * y + m[6]! * z + m[7]!,
    m[8]! * x + m[9]! * y + m[10]! * z + m[11]!,
  ];
}

export function applyDir(m: Mat4, x: number, y: number, z: number): Vec3 {
  return [
    m[0]! * x + m[1]! * y + m[2]! * z,
    m[4]! * x + m[5]! * y + m[6]! * z,
    m[8]! * x + m[9]! * y + m[10]! * z,
  ];
}

export const sub3 = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const add3 = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const scale3 = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];
export const dot3 = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross3 = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

export function norm3(v: Vec3): Vec3 {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}

/** "#rgb" or "#rrggbb" to 0..1 rgb. Anything else gives mid grey. */
export function hexToRgb(hex: string): Vec3 {
  let h = /^#[0-9a-fA-F]{3}$|^#[0-9a-fA-F]{6}$/.test(hex) ? hex.slice(1) : '808080';
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h, 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

export function emptyMesh(): MeshData {
  return { pos: [], nrm: [], idx: [] };
}

export function pushVert(mesh: MeshData, p: Vec3, n: Vec3): number {
  mesh.pos.push(p[0], p[1], p[2]);
  mesh.nrm.push(n[0], n[1], n[2]);
  return mesh.pos.length / 3 - 1;
}

/** Flat convex polygon, fan-triangulated, with its own face normal on every vertex. */
export function addPoly(mesh: MeshData, pts: Vec3[]): void {
  if (pts.length < 3) return;
  const p0 = pts[0] as Vec3;
  const n = norm3(cross3(sub3(pts[1] as Vec3, p0), sub3(pts[2] as Vec3, p0)));
  const ids = pts.map((p) => pushVert(mesh, p, n));
  for (let i = 1; i + 1 < ids.length; i++) mesh.idx.push(ids[0] as number, ids[i] as number, ids[i + 1] as number);
}

export function boxMesh(sx: number, sy: number, sz: number): MeshData {
  const x = sx / 2;
  const y = sy / 2;
  const z = sz / 2;
  const m = emptyMesh();
  addPoly(m, [[-x, -y, z], [x, -y, z], [x, y, z], [-x, y, z]]);
  addPoly(m, [[x, -y, -z], [-x, -y, -z], [-x, y, -z], [x, y, -z]]);
  addPoly(m, [[x, -y, z], [x, -y, -z], [x, y, -z], [x, y, z]]);
  addPoly(m, [[-x, -y, -z], [-x, -y, z], [-x, y, z], [-x, y, -z]]);
  addPoly(m, [[-x, y, z], [x, y, z], [x, y, -z], [-x, y, -z]]);
  addPoly(m, [[-x, -y, -z], [x, -y, -z], [x, -y, z], [-x, -y, z]]);
  return m;
}

/** Unit sphere (radius 1). The optional angle range leaves a wedge open, for cutaways. */
export function sphereMesh(seg = 16, rings = 10, phi0 = 0, phi1 = Math.PI * 2): MeshData {
  const m = emptyMesh();
  for (let i = 0; i <= rings; i++) {
    const th = (Math.PI * i) / rings;
    for (let j = 0; j <= seg; j++) {
      const ph = phi0 + ((phi1 - phi0) * j) / seg;
      const n: Vec3 = [Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph)];
      pushVert(m, n, n);
    }
  }
  const row = seg + 1;
  for (let i = 0; i < rings; i++) {
    for (let j = 0; j < seg; j++) {
      const a = i * row + j;
      const b = a + row;
      m.idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  return m;
}

/** Cylinder of radius 1 and height 1, centred on the origin (y from -0.5 to 0.5). */
export function cylinderMesh(seg = 16): MeshData {
  const m = emptyMesh();
  for (let j = 0; j <= seg; j++) {
    const ph = (Math.PI * 2 * j) / seg;
    const n: Vec3 = [Math.cos(ph), 0, Math.sin(ph)];
    pushVert(m, [n[0], 0.5, n[2]], n);
    pushVert(m, [n[0], -0.5, n[2]], n);
  }
  for (let j = 0; j < seg; j++) {
    const a = j * 2;
    m.idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  for (const y of [0.5, -0.5]) {
    const ny = y > 0 ? 1 : -1;
    const c = pushVert(m, [0, y, 0], [0, ny, 0]);
    const first = m.pos.length / 3;
    for (let j = 0; j <= seg; j++) {
      const ph = (Math.PI * 2 * j) / seg;
      pushVert(m, [Math.cos(ph), y, Math.sin(ph)], [0, ny, 0]);
    }
    for (let j = 0; j < seg; j++) m.idx.push(c, first + j, first + j + 1);
  }
  return m;
}

/** Cone: apex at y = 0.5, base radius 1 at y = -0.5. */
export function coneMesh(seg = 16): MeshData {
  const m = emptyMesh();
  for (let j = 0; j < seg; j++) {
    const p0 = (Math.PI * 2 * j) / seg;
    const p1 = (Math.PI * 2 * (j + 1)) / seg;
    const pm = (p0 + p1) / 2;
    const n0 = norm3([Math.cos(p0), 1, Math.sin(p0)]);
    const n1 = norm3([Math.cos(p1), 1, Math.sin(p1)]);
    const nm = norm3([Math.cos(pm), 1, Math.sin(pm)]);
    const apex = pushVert(m, [0, 0.5, 0], nm);
    const b0 = pushVert(m, [Math.cos(p0), -0.5, Math.sin(p0)], n0);
    const b1 = pushVert(m, [Math.cos(p1), -0.5, Math.sin(p1)], n1);
    m.idx.push(apex, b0, b1);
  }
  const c = pushVert(m, [0, -0.5, 0], [0, -1, 0]);
  const first = m.pos.length / 3;
  for (let j = 0; j <= seg; j++) pushVert(m, [Math.cos((Math.PI * 2 * j) / seg), -0.5, Math.sin((Math.PI * 2 * j) / seg)], [0, -1, 0]);
  for (let j = 0; j < seg; j++) m.idx.push(c, first + j, first + j + 1);
  return m;
}

/** Prism with a regular polygon base (radius 1), height 1, flat sides. */
export function prismMesh(sides = 3): MeshData {
  const m = emptyMesh();
  const ring = (y: number): Vec3[] => {
    const out: Vec3[] = [];
    for (let j = 0; j < sides; j++) {
      const ph = Math.PI / 2 + (Math.PI * 2 * j) / sides;
      out.push([Math.cos(ph), y, Math.sin(ph)]);
    }
    return out;
  };
  const top = ring(0.5);
  const bottom = ring(-0.5);
  for (let j = 0; j < sides; j++) {
    const k = (j + 1) % sides;
    addPoly(m, [bottom[j] as Vec3, bottom[k] as Vec3, top[k] as Vec3, top[j] as Vec3]);
  }
  addPoly(m, top);
  addPoly(m, [...bottom].reverse());
  return m;
}

/** Pyramid with a regular polygon base (radius 1, y = -0.5) and apex at y = 0.5. */
export function pyramidMesh(sides = 4): MeshData {
  const m = emptyMesh();
  const ph0 = sides === 4 ? Math.PI / 4 : Math.PI / 2;
  const base: Vec3[] = [];
  for (let j = 0; j < sides; j++) {
    const ph = ph0 + (Math.PI * 2 * j) / sides;
    base.push([Math.cos(ph), -0.5, Math.sin(ph)]);
  }
  const apex: Vec3 = [0, 0.5, 0];
  for (let j = 0; j < sides; j++) {
    const k = (j + 1) % sides;
    addPoly(m, [apex, base[j] as Vec3, base[k] as Vec3]);
  }
  addPoly(m, [...base].reverse());
  return m;
}

/** Torus in the xz plane: big radius R, tube radius r. */
export function torusMesh(R = 1, r = 0.3, segU = 24, segV = 10): MeshData {
  const m = emptyMesh();
  for (let i = 0; i <= segU; i++) {
    const u = (Math.PI * 2 * i) / segU;
    for (let j = 0; j <= segV; j++) {
      const v = (Math.PI * 2 * j) / segV;
      const p: Vec3 = [(R + r * Math.cos(v)) * Math.cos(u), r * Math.sin(v), (R + r * Math.cos(v)) * Math.sin(u)];
      pushVert(m, p, [Math.cos(v) * Math.cos(u), Math.sin(v), Math.cos(v) * Math.sin(u)]);
    }
  }
  const row = segV + 1;
  for (let i = 0; i < segU; i++) {
    for (let j = 0; j < segV; j++) {
      const a = i * row + j;
      const b = a + row;
      m.idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  return m;
}

/**
 * Matrix that stretches the unit cylinder into a bond (stick) from p0 to p1.
 * The cylinder keeps its own local axis; only the placement changes.
 */
export function bondMatrix(p0: Vec3, p1: Vec3, radius: number): Mat4 {
  const d = sub3(p1, p0);
  const len = Math.hypot(d[0], d[1], d[2]) || 1;
  const dn = scale3(d, 1 / len);
  const a = norm3(Math.abs(dn[1]) < 0.9 ? cross3(dn, [0, 1, 0]) : cross3(dn, [1, 0, 0]));
  const b = cross3(a, dn);
  const mid = scale3(add3(p0, p1), 0.5);
  return [
    a[0] * radius, dn[0] * len, b[0] * radius, mid[0],
    a[1] * radius, dn[1] * len, b[1] * radius, mid[1],
    a[2] * radius, dn[2] * len, b[2] * radius, mid[2],
    0, 0, 0, 1,
  ];
}

/** Places a local-space point at a position with a uniform scale (sphere atoms, bolts). */
export function placeAt(pos: Vec3, s: number): Mat4 {
  return [s, 0, 0, pos[0], 0, s, 0, pos[1], 0, 0, s, pos[2], 0, 0, 0, 1];
}

/** Collects objects for a scene while a model builder runs. */
export class SceneBuilder {
  readonly objects: SceneObject[] = [];

  add(part: string, color: string | Vec3, mesh: MeshData, m: Mat4 = IDENTITY, emissive = false): void {
    const rgb = typeof color === 'string' ? hexToRgb(color) : color;
    this.objects.push({ part, color: rgb, mesh, m, emissive });
  }
}
