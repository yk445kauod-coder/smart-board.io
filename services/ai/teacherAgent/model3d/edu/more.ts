/**
 * Second batch of educational models: more molecules, crystal lattices, a virus, a bacterium,
 * a neuron, blood cells, an Earth cut-away, a flower, a simple circuit, a magnet with its field
 * and a prism. Generated from code like the rest of the kit, with named parts.
 * These are teaching pictures: sizes and angles are close to real, not exact.
 */
import { IDENTITY, MeshData, SceneBuilder, Vec3, add3, addPoly, applyDir, applyPoint, boxMesh, cross3, dot3, emptyMesh, mul, norm3, rotX, rotY, rotZ, scale3, scaling, sphereMesh, sub3, translation } from '../geom';
import { EduGroup, EduModel, Keywords, TAU, ball, ellipsoid, eduModel, stick } from './kit';
import { MolAtom, MolBond, moleculeModel } from './molecules';

type Part = { id: string; ar: string; en: string };
type Build = (clip: string | null, t: number) => SceneBuilder;

function model(id: string, ar: string, en: string, group: EduGroup, kw: Keywords, parts: Part[], build: Build): EduModel {
  return eduModel({ id, ar, en, group, kw, parts, clips: [], pitch: 0.2, shadow: false, radius: 1, ground: -1, build });
}

/** Planar-to-space helper: a polygon oriented so that its normal points along want. */
function poly(m: MeshData, pts: Vec3[], want: Vec3): void {
  const n = cross3(sub3(pts[1] as Vec3, pts[0] as Vec3), sub3(pts[2] as Vec3, pts[0] as Vec3));
  addPoly(m, dot3(n, want) < 0 ? [...pts].reverse() : pts);
}

// ---------- molecules (Angstrom coordinates, scaled by K like the rest of the molecule kit) ----------

const K = 1.6;
const B = (a: number, b: number, order: 1 | 2 | 3 = 1): MolBond => ({ a, b, order });

function molecule(id: string, ar: string, en: string, formula: string, atoms: MolAtom[], bonds: MolBond[], kw: Keywords): EduModel {
  return moleculeModel({ id, ar, en, formula, atoms, bonds, kw });
}

/** Glucose in ring form: a six-atom ring (one ring oxygen), hydroxyl groups, and a CH2OH arm. */
function glucoseParts(): { atoms: MolAtom[]; bonds: MolBond[] } {
  const atoms: MolAtom[] = [];
  const bonds: MolBond[] = [];
  const add = (el: string, p: [number, number, number]): number => atoms.push({ el, pos: [p[0] * K, p[1] * K, p[2] * K] }) - 1;
  const link = (a: number, b: number): void => {
    bonds.push(B(a, b));
  };
  const angles = [0, 60, 120, 180, 240, 300];
  const pos = (deg: number, r: number, z: number): [number, number, number] => [
    r * Math.cos((deg * Math.PI) / 180),
    r * Math.sin((deg * Math.PI) / 180),
    z,
  ];
  const ring = angles.map((d, i) => add(i === 0 ? 'O' : 'C', pos(d, 1.45, 0)));
  for (let i = 0; i < 6; i++) link(ring[i] as number, ring[(i + 1) % 6] as number);
  for (let i = 1; i < 6; i++) {
    const deg = angles[i] as number;
    const c = ring[i] as number;
    link(c, add('H', pos(deg, 1.95, -0.9)));
    if (i === 5) {
      const [cx, cy] = pos(deg, 2.5, 0.3);
      const c6 = add('C', [cx, cy, 0.3]);
      link(c, c6);
      const o6 = add('O', [cx + 0.6, cy - 0.9, 0.9]);
      link(c6, o6);
      link(o6, add('H', [cx + 0.9, cy - 1.6, 1.4]));
      link(c6, add('H', [cx + 0.35, cy - 0.6, -0.6]));
      link(c6, add('H', [cx - 0.5, cy - 0.7, -0.5]));
    } else {
      const o = add('O', pos(deg, 2.45, 0.5));
      link(c, o);
      link(o, add('H', pos(deg, 3.3, 1.0)));
    }
  }
  return { atoms, bonds };
}

// ---------- crystals ----------

interface Site {
  p: Vec3;
  part: string;
  color: string;
}

/** Ball lattice: a bond is drawn between every pair of sites closer than cut. */
function lattice(sites: Site[], cut: number, r: number, bondPart: string): SceneBuilder {
  const b = new SceneBuilder();
  for (const s of sites) ball(b, s.part, s.color, s.p, r);
  for (let i = 0; i < sites.length; i++) {
    for (let j = i + 1; j < sites.length; j++) {
      const p = (sites[i] as Site).p;
      const q = (sites[j] as Site).p;
      if (Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) <= cut + 1e-6) stick(b, bondPart, '#94a3b8', p, q, 0.05);
    }
  }
  return b;
}

/** Twelve edges of a cube with half-side s, centred on the origin. */
function cubeEdges(b: SceneBuilder, part: string, s: number): void {
  const c = [-s, s];
  for (const x of c) for (const y of c) stick(b, part, '#cbd5e1', [x, y, -s], [x, y, s], 0.025);
  for (const x of c) for (const z of c) stick(b, part, '#cbd5e1', [x, -s, z], [x, s, z], 0.025);
  for (const y of c) for (const z of c) stick(b, part, '#cbd5e1', [-s, y, z], [s, y, z], 0.025);
}

function diamondSites(): Site[] {
  const out: Site[] = [];
  const A = 1.9;
  const fcc = [[0, 0, 0], [0, 0.5, 0.5], [0.5, 0, 0.5], [0.5, 0.5, 0]];
  for (let i = 0; i < 2; i++)
    for (let j = 0; j < 2; j++)
      for (let k = 0; k < 2; k++)
        for (const f of fcc)
          for (const sh of [0, 0.25]) {
            out.push({
              p: [(i + (f[0] as number) + sh - 1) * A, (j + (f[1] as number) + sh - 1) * A, (k + (f[2] as number) + sh - 1) * A],
              part: 'carbon_atoms',
              color: '#e2e8f0',
            });
          }
  return out;
}

function graphiteSites(): Site[] {
  const out: Site[] = [];
  const ca = 1;
  const a1x = Math.sqrt(3) * ca;
  const a2x = (Math.sqrt(3) / 2) * ca;
  const a2y = 1.5 * ca;
  for (let layer = 0; layer < 2; layer++) {
    const z = layer * 1.4;
    const shift = layer === 0 ? 0 : ca;
    for (let n = -3; n <= 3; n++)
      for (let m = -3; m <= 3; m++) {
        const x = n * a1x + m * a2x;
        const y = m * a2y;
        for (const py of [y, y + ca]) {
          const px = x;
          const yy = py + shift;
          if (Math.abs(px) <= 2.6 && Math.abs(yy) <= 2.3) {
            out.push({ p: [px, yy, z], part: `layer_${layer + 1}`, color: layer === 0 ? '#475569' : '#64748b' });
          }
        }
      }
  }
  return out;
}

// ---------- virus, bacterium, neuron ----------

function virus(): SceneBuilder {
  const b = new SceneBuilder();
  ellipsoid(b, 'envelope', '#a78bfa', [0, 0, 0], [1, 1, 1]);
  const N = 36;
  for (let i = 0; i < N; i++) {
    const y = 1 - (2 * (i + 0.5)) / N;
    const rr = Math.sqrt(1 - y * y);
    const th = i * 2.39996;
    const d: Vec3 = [Math.cos(th) * rr, y, Math.sin(th) * rr];
    stick(b, 'spikes', '#f97316', scale3(d, 0.95), scale3(d, 1.5), 0.05);
    ball(b, 'spike_tips', '#fde68a', scale3(d, 1.6), 0.1);
  }
  return b;
}

function bacterium(): SceneBuilder {
  const b = new SceneBuilder();
  ellipsoid(b, 'cell_wall', '#86efac', [0, 0, 0], [1.0, 0.42, 0.42]);
  const fl: Vec3[] = [];
  for (let k = 0; k <= 60; k++) {
    const t = k / 60;
    const a = t * TAU * 4;
    fl.push([1.0 + t * 2.6, 0.16 * Math.cos(a), 0.16 * Math.sin(a)]);
  }
  for (let k = 0; k < fl.length - 1; k++) stick(b, 'flagellum', '#fde047', fl[k] as Vec3, fl[k + 1] as Vec3, 0.03);
  for (let k = 0; k < 14; k++) {
    const x = -0.7 + (1.4 * k) / 13;
    const a = k * 2.4;
    const rad = 0.42 * Math.sqrt(1 - x * x);
    stick(b, 'pili', '#e2e8f0', [x, rad * Math.cos(a), rad * Math.sin(a)], [x, (rad + 0.35) * Math.cos(a), (rad + 0.35) * Math.sin(a)], 0.02);
  }
  return b;
}

function neuron(): SceneBuilder {
  const b = new SceneBuilder();
  ball(b, 'cell_body', '#a78bfa', [0, 0, 0], 0.5);
  const roots: Vec3[] = [
    [-1, 0.6, 0],
    [-1, -0.6, 0],
    [-0.3, 1, 0.3],
    [-0.4, -1, -0.2],
    [-1, 0, 0.5],
    [0.3, 0.9, -0.3],
    [0.2, -0.9, 0.4],
  ];
  for (const r of roots) {
    const d = norm3(r);
    const p1 = scale3(d, 1.4);
    stick(b, 'dendrites', '#c4b5fd', scale3(d, 0.5), p1, 0.07);
    for (const sgn of [1, -1]) {
      const d2 = norm3(applyDir(rotZ(sgn * 0.6), d[0], d[1], d[2]));
      stick(b, 'dendrites', '#c4b5fd', p1, add3(p1, scale3(d2, 0.8)), 0.05);
    }
  }
  stick(b, 'axon', '#fbbf24', [0.5, 0, 0], [3.6, 0, 0], 0.05);
  for (let x = 0.9; x + 0.5 <= 3.2; x += 0.6) stick(b, 'myelin_sheath', '#e5e7eb', [x, 0, 0], [x + 0.46, 0, 0], 0.15);
  const ends: Vec3[] = [
    [3.95, 0.35, 0],
    [3.95, -0.35, 0],
    [3.95, 0, 0.35],
    [3.95, 0, -0.35],
  ];
  for (const e of ends) {
    stick(b, 'axon_terminals', '#fb7185', [3.6, 0, 0], e, 0.04);
    ball(b, 'axon_terminals', '#fb7185', e, 0.1);
  }
  return b;
}

// ---------- blood cells ----------

/** Biconcave disc (red blood cell) in the x-z plane, thickness along y. */
function discMesh(): MeshData {
  const m = emptyMesh();
  const N = 14;
  const M = 36;
  const half = (r: number): number => 0.3 * Math.sqrt(1 - r * r) * (0.207 + 2.003 * r * r - 1.123 * r ** 4);
  const P = (i: number, j: number, s: number): Vec3 => {
    const r = 0.001 + (i / N) * 0.999;
    const a = (j / M) * TAU;
    return [r * Math.cos(a), s * half(r), r * Math.sin(a)];
  };
  for (const s of [1, -1]) {
    for (let i = 0; i < N; i++) {
      for (let j = 0; j < M; j++) {
        poly(m, [P(i, j, s), P(i + 1, j, s), P(i + 1, j + 1, s), P(i, j + 1, s)], [0, s, 0]);
      }
    }
  }
  return m;
}

function bloodCells(): SceneBuilder {
  const b = new SceneBuilder();
  const disc = discMesh();
  b.add('red_blood_cells', '#dc2626', disc, mul(translation(-2.0, 0, 0), rotZ(0.3)));
  b.add('red_blood_cells', '#dc2626', disc, mul(translation(0.3, 0.2, 0.7), rotX(0.9)));
  ball(b, 'white_blood_cell', '#c4b5fd', [2.6, 0, -0.9], 0.8);
  ellipsoid(b, 'platelets', '#fbbf24', [-0.7, -0.75, -1.5], [0.2, 0.08, 0.2]);
  ellipsoid(b, 'platelets', '#fbbf24', [-0.2, -0.8, -1.7], [0.18, 0.07, 0.18]);
  return b;
}

// ---------- Earth cut-away, flower, circuit, magnet, prism ----------

function earthLayers(): SceneBuilder {
  const b = new SceneBuilder();
  const half = sphereMesh(28, 18, 0, Math.PI);
  const layers: [string, string, number][] = [
    ['crust', '#92400e', 1.0],
    ['mantle', '#f97316', 0.84],
    ['outer_core', '#facc15', 0.52],
    ['inner_core', '#dc2626', 0.24],
  ];
  for (const [part, color, r] of layers) b.add(part, color, half, scaling(r, r, r));
  return b;
}

function flower(): SceneBuilder {
  const b = new SceneBuilder();
  stick(b, 'stem', '#16a34a', [0, -2.2, 0], [0, 0, 0], 0.07);
  ellipsoid(b, 'stem', '#22c55e', [0, 0.05, 0], [0.22, 0.12, 0.22]);
  for (let k = 0; k < 5; k++) {
    const a = (k * TAU) / 5;
    ellipsoid(b, 'sepals', '#15803d', [0.32 * Math.cos(a), -0.12, 0.32 * Math.sin(a)], [0.3, 0.08, 0.13], rotY(-a));
    ellipsoid(b, 'petals', '#f472b6', [0.62 * Math.cos(a), 0.22, 0.62 * Math.sin(a)], [0.5, 0.07, 0.26], rotY(-a));
  }
  for (let k = 0; k < 6; k++) {
    const a = (k * TAU) / 6 + 0.3;
    const base: Vec3 = [0.1 * Math.cos(a), 0.25, 0.1 * Math.sin(a)];
    const tip: Vec3 = [0.5 * Math.cos(a), 0.85, 0.5 * Math.sin(a)];
    stick(b, 'stamens', '#fef08a', base, tip, 0.025);
    ball(b, 'stamens', '#facc15', tip, 0.07);
  }
  ellipsoid(b, 'pistil', '#86efac', [0, 0.12, 0], [0.16, 0.16, 0.16]);
  stick(b, 'pistil', '#86efac', [0, 0.2, 0], [0, 1.05, 0], 0.04);
  ball(b, 'pistil', '#fde047', [0, 1.12, 0], 0.1);
  return b;
}

function circuit(): SceneBuilder {
  const b = new SceneBuilder();
  const W = '#b45309';
  stick(b, 'battery', '#64748b', [-2, -0.45, 0], [-2, 0.45, 0], 0.28);
  stick(b, 'battery', '#facc15', [-2, 0.45, 0], [-2, 0.62, 0], 0.1);
  stick(b, 'battery', '#facc15', [-2, -0.62, 0], [-2, -0.45, 0], 0.1);
  stick(b, 'wires', W, [-2, 0.62, 0], [2, 0.62, 0], 0.05);
  stick(b, 'wires', W, [2, 0.62, 0], [2, 0.32, 0], 0.05);
  stick(b, 'wires', W, [2, 0, 0], [2, -0.62, 0], 0.05);
  stick(b, 'wires', W, [2, -0.62, 0], [0.32, -0.62, 0], 0.05);
  stick(b, 'wires', W, [-0.32, -0.62, 0], [-2, -0.62, 0], 0.05);
  stick(b, 'switch', '#334155', [2, 0.32, 0], [1.6, 0.62, 0], 0.03);
  ball(b, 'switch', '#334155', [2, 0.32, 0], 0.06);
  ball(b, 'switch', '#facc15', [2, 0, 0], 0.06);
  ball(b, 'bulb', '#fde047', [0, -0.62, 0], 0.32, false, true);
  return b;
}

function magnet(): SceneBuilder {
  const b = new SceneBuilder();
  b.add('north_pole', '#dc2626', boxMesh(0.5, 0.5, 0.7), translation(0, 0, 0.35));
  b.add('south_pole', '#2563eb', boxMesh(0.5, 0.5, 0.7), translation(0, 0, -0.35));
  const inside = (p: Vec3): boolean => Math.abs(p[0]) < 0.32 && Math.abs(p[2]) < 0.72;
  for (const L of [1.3, 2.1]) {
    for (const rot of [0, TAU / 3, (2 * TAU) / 3]) {
      for (const sx of [1, -1]) {
        const pts: Vec3[] = [];
        for (let k = 1; k < 48; k++) {
          const th = (k / 48) * Math.PI;
          const r = L * Math.sin(th) ** 2;
          pts.push(applyPoint(rotZ(rot), sx * r * Math.sin(th), 0, r * Math.cos(th)));
        }
        for (let i = 0; i + 1 < pts.length; i++) {
          const p = pts[i] as Vec3;
          const q = pts[i + 1] as Vec3;
          if (inside(p) || inside(q)) continue;
          stick(b, 'field_lines', '#f59e0b', p, q, 0.025);
        }
      }
    }
  }
  return b;
}

function prism(): SceneBuilder {
  const b = new SceneBuilder();
  const T: [number, number][] = [
    [-0.9, -0.6],
    [0.9, -0.6],
    [0, 0.9],
  ];
  const h = 0.8;
  const front: Vec3[] = T.map(([x, y]) => [x, y, h]);
  const back: Vec3[] = T.map(([x, y]) => [x, y, -h]);
  const m = emptyMesh();
  poly(m, front, [0, 0, 1]);
  poly(m, [...back].reverse(), [0, 0, -1]);
  for (let i = 0; i < 3; i++) {
    const j = (i + 1) % 3;
    const [x0, y0] = T[i] as [number, number];
    const [x1, y1] = T[j] as [number, number];
    poly(m, [front[i] as Vec3, front[j] as Vec3, back[j] as Vec3, back[i] as Vec3], norm3([y1 - y0, -(x1 - x0), 0]));
  }
  b.add('prism', '#bae6fd', m, IDENTITY);
  stick(b, 'white_light', '#f8fafc', [-3.2, 0.15, 0], [-0.45, 0.15, 0], 0.05);
  const colours = ['#ef4444', '#f97316', '#facc15', '#22c55e', '#3b82f6', '#8b5cf6'];
  colours.forEach((c, k) => stick(b, 'spectrum', c, [0.45, 0.15, 0], [3.0, 1.05 - k * 0.42, 0], 0.04));
  return b;
}

// ---------- the batch ----------

export const MORE_MODELS: EduModel[] = (() => {
  const G = glucoseParts();
  return [
    molecule('molecule.ethanol', 'جزيء الإيثانول (الكحول)', 'ethanol molecule', 'C2H6O',
      [
        { el: 'C', pos: [-1.3 * K, -0.3 * K, 0] }, { el: 'C', pos: [0, 0.4 * K, 0] }, { el: 'O', pos: [1.25 * K, -0.3 * K, 0] },
        { el: 'H', pos: [2.05 * K, 0.3 * K, 0] }, { el: 'H', pos: [-2.0 * K, 0.45 * K, 0] }, { el: 'H', pos: [-1.3 * K, -1.4 * K, 0.95 * K] },
        { el: 'H', pos: [-1.3 * K, -1.4 * K, -0.95 * K] }, { el: 'H', pos: [0, 1.5 * K, 0.95 * K] }, { el: 'H', pos: [0, 1.5 * K, -0.95 * K] },
      ],
      [B(0, 1), B(1, 2), B(2, 3), B(0, 4), B(0, 5), B(0, 6), B(1, 7), B(1, 8)],
      { en: ['ethanol', 'alcohol', 'ethyl alcohol', 'C2H6O', 'molecule'], ar: ['إيثانول', 'الإيثانول', 'كحول', 'الكحول', 'جزيء'] }),
    molecule('molecule.hcl', 'جزيء كلوريد الهيدروجين', 'hydrogen chloride molecule', 'HCl',
      [{ el: 'H', pos: [-0.64 * K, 0, 0] }, { el: 'Cl', pos: [0.64 * K, 0, 0] }],
      [B(0, 1)],
      { en: ['hydrogen chloride', 'HCl', 'hydrochloric acid', 'molecule'], ar: ['كلوريد الهيدروجين', 'حمض الهيدروكلوريك', 'هيدروكلوريك', 'جزيء'] }),
    molecule('molecule.h2o2', 'جزيء فوق أكسيد الهيدروجين (ماء الأكسجين)', 'hydrogen peroxide molecule', 'H2O2',
      [{ el: 'O', pos: [-0.74 * K, 0, 0] }, { el: 'O', pos: [0.74 * K, 0, 0] }, { el: 'H', pos: [-1.0 * K, 0.75 * K, 0.6 * K] }, { el: 'H', pos: [1.0 * K, -0.75 * K, 0.6 * K] }],
      [B(0, 1), B(0, 2), B(1, 3)],
      { en: ['hydrogen peroxide', 'H2O2', 'peroxide', 'molecule'], ar: ['فوق أكسيد الهيدروجين', 'بيروكسيد الهيدروجين', 'ماء الأكسجين', 'جزيء'] }),
    molecule('molecule.ethene', 'جزيء الإيثين', 'ethene (ethylene) molecule', 'C2H4',
      [
        { el: 'C', pos: [-0.67 * K, 0, 0] }, { el: 'C', pos: [0.67 * K, 0, 0] },
        { el: 'H', pos: [-1.24 * K, 0.93 * K, 0] }, { el: 'H', pos: [-1.24 * K, -0.93 * K, 0] },
        { el: 'H', pos: [1.24 * K, 0.93 * K, 0] }, { el: 'H', pos: [1.24 * K, -0.93 * K, 0] },
      ],
      [B(0, 1, 2), B(0, 2), B(0, 3), B(1, 4), B(1, 5)],
      { en: ['ethene', 'ethylene', 'double bond', 'C2H4', 'molecule'], ar: ['إيثين', 'الإيثين', 'إيثيلين', 'رابطة ثنائية', 'جزيء'] }),
    molecule('molecule.acetic_acid', 'جزيء حمض الخليك', 'acetic acid molecule', 'C2H4O2',
      [
        { el: 'C', pos: [-1.3 * K, -0.2 * K, 0] }, { el: 'C', pos: [0, 0.35 * K, 0] },
        { el: 'O', pos: [0.1 * K, 1.55 * K, 0] }, { el: 'O', pos: [1.1 * K, -0.4 * K, 0] },
        { el: 'H', pos: [1.95 * K, -0.1 * K, 0] }, { el: 'H', pos: [-2.0 * K, 0.45 * K, 0] },
        { el: 'H', pos: [-1.4 * K, -1.35 * K, 0.9 * K] }, { el: 'H', pos: [-1.4 * K, -1.35 * K, -0.9 * K] },
      ],
      [B(0, 1), B(1, 2, 2), B(1, 3), B(3, 4), B(0, 5), B(0, 6), B(0, 7)],
      { en: ['acetic acid', 'vinegar', 'carboxylic acid', 'C2H4O2', 'molecule'], ar: ['حمض الخليك', 'حمض الخل', 'الخل', 'حمض', 'جزيء'] }),
    molecule('molecule.glucose', 'جزيء الجلوكوز (شكل الحلقة)', 'glucose molecule (ring form)', 'C6H12O6', G.atoms, G.bonds,
      { en: ['glucose', 'sugar', 'C6H12O6', 'molecule'], ar: ['جلوكوز', 'الجلوكوز', 'سكر', 'السكر', 'جزيء'] }),
    model('crystal.diamond', 'الماس (شبكة الكربون)', 'diamond crystal lattice', 'molecules',
      { en: ['diamond', 'crystal', 'lattice', 'carbon', 'tetrahedral'], ar: ['الماس', 'ماس', 'بلورة', 'شبكة بلورية', 'الكربون'] },
      [{ id: 'carbon_atoms', ar: 'ذرات الكربون', en: 'carbon atoms' }, { id: 'bonds', ar: 'الروابط', en: 'bonds' }],
      () => lattice(diamondSites(), 0.9, 0.17, 'bonds')),
    model('crystal.graphite', 'الجرافيت (طبقات الكربون)', 'graphite layers', 'molecules',
      { en: ['graphite', 'layers', 'carbon', 'lattice', 'hexagonal'], ar: ['الجرافيت', 'جرافيت', 'طبقات الكربون', 'الكربون', 'شبكة سداسية'] },
      [{ id: 'layer_1', ar: 'الطبقة الأولى', en: 'layer 1' }, { id: 'layer_2', ar: 'الطبقة الثانية', en: 'layer 2' }, { id: 'bonds', ar: 'الروابط', en: 'bonds' }],
      () => lattice(graphiteSites(), 1.1, 0.13, 'bonds')),
    model('crystal.fcc', 'شبكة مكعبة متمركزة الأوجه (FCC)', 'face-centred cubic unit cell', 'molecules',
      { en: ['FCC', 'face centred cubic', 'unit cell', 'crystal', 'lattice', 'metal'], ar: ['مكعبة متمركزة الأوجه', 'متمركزة الأوجه', 'الخلية الوحدة', 'بلورة', 'شبكة بلورية'] },
      [{ id: 'atoms', ar: 'الذرات', en: 'atoms' }, { id: 'bonds', ar: 'الروابط', en: 'bonds' }, { id: 'cube_edges', ar: 'أحرف المكعب', en: 'cube edges' }],
      () => {
        const sites: Site[] = [];
        for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) sites.push({ p: [x, y, z], part: 'atoms', color: '#60a5fa' });
        for (const p of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) sites.push({ p: p as Vec3, part: 'atoms', color: '#60a5fa' });
        const b = lattice(sites, 1.5, 0.2, 'bonds');
        cubeEdges(b, 'cube_edges', 1);
        return b;
      }),
    model('crystal.bcc', 'شبكة مكعبة متمركزة الجسم (BCC)', 'body-centred cubic unit cell', 'molecules',
      { en: ['BCC', 'body centred cubic', 'unit cell', 'crystal', 'lattice', 'metal'], ar: ['مكعبة متمركزة الجسم', 'متمركزة الجسم', 'الخلية الوحدة', 'بلورة', 'شبكة بلورية'] },
      [{ id: 'atoms', ar: 'ذرات الأركان', en: 'corner atoms' }, { id: 'center_atom', ar: 'الذرة في المركز', en: 'centre atom' }, { id: 'bonds', ar: 'الروابط', en: 'bonds' }, { id: 'cube_edges', ar: 'أحرف المكعب', en: 'cube edges' }],
      () => {
        const sites: Site[] = [];
        for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) sites.push({ p: [x, y, z], part: 'atoms', color: '#60a5fa' });
        sites.push({ p: [0, 0, 0], part: 'center_atom', color: '#f472b6' });
        const b = lattice(sites, 1.8, 0.2, 'bonds');
        cubeEdges(b, 'cube_edges', 1);
        return b;
      }),
    model('virus.spike', 'فيروس بشوك (رسم توضيحي)', 'virus with spikes (illustration)', 'biology',
      { en: ['virus', 'spike', 'corona', 'capsid', 'infection'], ar: ['فيروس', 'فيروسات', 'كورونا', 'بروتينات الشوك', 'عدوى'] },
      [{ id: 'envelope', ar: 'الغلاف الخارجي', en: 'envelope' }, { id: 'spikes', ar: 'بروتينات الشوك', en: 'spikes' }, { id: 'spike_tips', ar: 'أطراف الشوك', en: 'spike tips' }],
      virus),
    model('bacterium.rod', 'بكتيريا عصوية', 'rod-shaped bacterium', 'biology',
      { en: ['bacterium', 'bacteria', 'cell wall', 'flagellum', 'microbe'], ar: ['بكتيريا', 'البكتيريا', 'بكتيرية', 'جدار الخلية', 'سوط', 'ميكروب'] },
      [{ id: 'cell_wall', ar: 'جسم الخلية وجدارها', en: 'cell body and wall' }, { id: 'flagellum', ar: 'السوط', en: 'flagellum' }, { id: 'pili', ar: 'الأهداب القصيرة', en: 'pili' }],
      bacterium),
    model('neuron.cell', 'الخلية العصبية', 'neuron', 'biology',
      { en: ['neuron', 'nerve cell', 'axon', 'dendrites', 'myelin'], ar: ['عصبون', 'الخلية العصبية', 'خلية عصبية', 'العصبون', 'محور عصبي', 'تغصنات'] },
      [
        { id: 'cell_body', ar: 'جسم الخلية', en: 'cell body' }, { id: 'dendrites', ar: 'التغصنات (المستقبلات)', en: 'dendrites' },
        { id: 'axon', ar: 'المحور العصبي', en: 'axon' }, { id: 'myelin_sheath', ar: 'غمد النخاعين', en: 'myelin sheath' },
        { id: 'axon_terminals', ar: 'النهايات العصبية', en: 'axon terminals' },
      ],
      neuron),
    model('blood.cells', 'خلايا الدم (الحمراء والبيضاء والصفائح)', 'blood cells', 'biology',
      { en: ['blood', 'blood cells', 'red blood cell', 'white blood cell', 'platelets'], ar: ['الدم', 'كرات الدم', 'خلايا الدم', 'كرية الدم', 'كرات الدم الحمراء', 'كرات الدم البيضاء', 'الصفائح الدموية'] },
      [
        { id: 'red_blood_cells', ar: 'كرات الدم الحمراء', en: 'red blood cells' },
        { id: 'white_blood_cell', ar: 'كرة الدم البيضاء', en: 'white blood cell' },
        { id: 'platelets', ar: 'الصفائح الدموية', en: 'platelets' },
      ],
      bloodCells),
    model('earth.layers', 'طبقات الأرض (مقطع)', 'Earth layers cut-away', 'space',
      { en: ['Earth layers', 'core', 'mantle', 'crust', 'cut-away', 'inside the Earth'], ar: ['طبقات الأرض', 'باطن الأرض', 'لب الأرض', 'الوشاح', 'القشرة الأرضية', 'اللب', 'قشرة الأرض'] },
      [
        { id: 'crust', ar: 'القشرة الأرضية', en: 'crust' }, { id: 'mantle', ar: 'الوشاح', en: 'mantle' },
        { id: 'outer_core', ar: 'اللب الخارجي', en: 'outer core' }, { id: 'inner_core', ar: 'اللب الداخلي', en: 'inner core' },
      ],
      earthLayers),
    model('plant.flower', 'زهرة (تشريح)', 'flower anatomy', 'biology',
      { en: ['flower', 'petal', 'stamen', 'pistil', 'plant anatomy', 'sepal'], ar: ['زهرة', 'الزهرة (النبات)', 'أجزاء الزهرة', 'سداة', 'مدقة', 'بتلات', 'تشريح الزهرة'] },
      [
        { id: 'stem', ar: 'الساق والقاعدة', en: 'stem and receptacle' }, { id: 'sepals', ar: 'الكأس (السبلات)', en: 'sepals' },
        { id: 'petals', ar: 'البتلات', en: 'petals' }, { id: 'stamens', ar: 'الأسدية (السداة)', en: 'stamens' },
        { id: 'pistil', ar: 'المتاع (المدقة)', en: 'pistil' },
      ],
      flower),
    model('circuit.simple', 'دائرة كهربية بسيطة', 'simple electric circuit', 'physics',
      { en: ['circuit', 'electric circuit', 'battery', 'bulb', 'switch', 'electricity'], ar: ['دائرة كهربية', 'دائرة كهربائية', 'الدائرة الكهربية', 'بطارية', 'مصباح', 'مفتاح', 'كهرباء'] },
      [
        { id: 'battery', ar: 'البطارية', en: 'battery' }, { id: 'wires', ar: 'الأسلاك', en: 'wires' },
        { id: 'switch', ar: 'المفتاح (مفتوح)', en: 'switch (open)' }, { id: 'bulb', ar: 'المصباح', en: 'bulb' },
      ],
      circuit),
    model('magnet.field', 'المغناطيس والمجال المغناطيسي', 'bar magnet and magnetic field', 'physics',
      { en: ['magnet', 'magnetic field', 'north pole', 'south pole', 'magnetism'], ar: ['مغناطيس', 'المغناطيس', 'المجال المغناطيسي', 'القطب الشمالي', 'القطب الجنوبي', 'مغناطيسية'] },
      [
        { id: 'north_pole', ar: 'القطب الشمالي (أحمر)', en: 'north pole (red)' }, { id: 'south_pole', ar: 'القطب الجنوبي (أزرق)', en: 'south pole (blue)' },
        { id: 'field_lines', ar: 'خطوط المجال', en: 'field lines' },
      ],
      magnet),
    model('light.prism', 'المنشور الضوئي وتحليل الضوء', 'prism and light spectrum', 'physics',
      { en: ['prism', 'light', 'spectrum', 'rainbow', 'refraction', 'white light'], ar: ['منشور ضوئي', 'منشور', 'المنشور', 'تحليل الضوء', 'الطيف', 'قوس قزح', 'الضوء الأبيض'] },
      [
        { id: 'prism', ar: 'المنشور الزجاجي', en: 'glass prism' }, { id: 'white_light', ar: 'الضوء الأبيض الساقط', en: 'white light' },
        { id: 'spectrum', ar: 'ألوان الطيف', en: 'spectrum colours' },
      ],
      prism),
  ];
})();

export const MORE_IDS: string[] = MORE_MODELS.map((m) => m.id);
