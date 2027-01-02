/**
 * Shared helpers for the educational model kit. Every model is generated from
 * data in code (no files), so it works offline, has named parts for labels and
 * highlights, and exports to GLB through glb.ts.
 */
import { IDENTITY, Mat4, SceneBuilder, Vec3, applyPoint, bondMatrix, cylinderMesh, mul, placeAt, rotX, rotY, sphereMesh, torusMesh, translation } from '../geom';
import type { ClipInfo, ModelDef, PartInfo } from '../models';

export const TAU = Math.PI * 2;
export const HI = sphereMesh(20, 14);
export const LO = sphereMesh(12, 8);
export const CYL = cylinderMesh(14);

export type EduGroup = 'atoms' | 'molecules' | 'biology' | 'space' | 'geometry' | 'physics';
export interface Keywords {
  en: string[];
  ar: string[];
}
export interface EduModel extends ModelDef {
  group: EduGroup;
  kw: Keywords;
}

export interface EduSpec {
  id: string;
  ar: string;
  en: string;
  group: EduGroup;
  kw: Keywords;
  parts: PartInfo[];
  clips?: ClipInfo[];
  pitch: number;
  shadow: boolean;
  radius: number;
  ground: number;
  build: (clip: string | null, t: number) => SceneBuilder;
}

/**
 * Tight frame: the radius and floor height come from the drawn geometry (rest pose and a few
 * animation phases), so every model fills its tile and nothing is clipped.
 */
export function fitFrame(build: EduSpec['build'], clips: ClipInfo[]): { radius: number; ground: number } {
  const runs: [string | null, number][] = [[null, 0]];
  for (const c of clips) for (const t of [0.25, 0.5, 0.75]) runs.push([c.id, t]);
  let r = 0.5;
  let low = 0;
  for (const [clip, t] of runs) {
    for (const o of build(clip, t).objects) {
      const v = o.mesh.pos;
      for (let i = 0; i < v.length; i += 3) {
        const p = applyPoint(o.m, v[i] as number, v[i + 1] as number, v[i + 2] as number);
        r = Math.max(r, Math.hypot(p[0], p[1], p[2]));
        low = Math.min(low, p[1]);
      }
    }
  }
  return { radius: r * 1.12, ground: low - 0.04 * r };
}

export function eduModel(s: EduSpec): EduModel {
  const fit = fitFrame(s.build, s.clips ?? []);
  return {
    id: s.id,
    ar: s.ar,
    en: s.en,
    group: s.group,
    kw: s.kw,
    parts: s.parts,
    clips: s.clips ?? [],
    pitch: s.pitch,
    shadow: s.shadow,
    radius: fit.radius,
    ground: fit.ground,
    center: [0, 0, 0],
    build: s.build,
  };
}

/** A sphere at pos with radius r. lo uses the coarse mesh (many small atoms). */
export function ball(b: SceneBuilder, part: string, color: string, pos: Vec3, r: number, lo = false, emissive = false): void {
  b.add(part, color, lo ? LO : HI, placeAt(pos, r), emissive);
}

/** A stick from p0 to p1 with radius r. */
export function stick(b: SceneBuilder, part: string, color: string, p0: Vec3, p1: Vec3, r: number): void {
  b.add(part, color, CYL, bondMatrix(p0, p1, r));
}

/** A sphere stretched to radii (rx, ry, rz), then rotated and moved to pos. */
export function ellipsoid(b: SceneBuilder, part: string, color: string, pos: Vec3, radii: Vec3, rot: Mat4 = IDENTITY): void {
  b.add(part, color, HI, mul(translation(pos[0], pos[1], pos[2]), mul(rot, [radii[0], 0, 0, 0, 0, radii[1], 0, 0, 0, 0, radii[2], 0, 0, 0, 0, 1])));
}

/** A thin ring (torus) of radius R in the horizontal plane, moved by m. */
export function ring(b: SceneBuilder, part: string, color: string, R: number, tube: number, m: Mat4): void {
  b.add(part, color, torusMesh(R, tube, 64, 8), m);
}

/** Deterministic pseudo-random number in [0, 1) for layout, so every build is the same. */
export function rnd(i: number): number {
  const x = Math.sin(i * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

export { applyPoint, rotX, rotY, mul, translation };

// ---------- atoms ----------

export interface Element {
  z: number;
  symbol: string;
  ar: string;
  en: string;
  /** Neutrons in the most common isotope (for the nucleus picture only). */
  neutrons: number;
}

export const ELEMENTS: Element[] = [
  { z: 1, symbol: 'H', ar: 'الهيدروجين', en: 'hydrogen', neutrons: 0 },
  { z: 2, symbol: 'He', ar: 'الهيليوم', en: 'helium', neutrons: 2 },
  { z: 3, symbol: 'Li', ar: 'الليثيوم', en: 'lithium', neutrons: 4 },
  { z: 4, symbol: 'Be', ar: 'البريليوم', en: 'beryllium', neutrons: 5 },
  { z: 5, symbol: 'B', ar: 'البورون', en: 'boron', neutrons: 6 },
  { z: 6, symbol: 'C', ar: 'الكربون', en: 'carbon', neutrons: 6 },
  { z: 7, symbol: 'N', ar: 'النيتروجين', en: 'nitrogen', neutrons: 7 },
  { z: 8, symbol: 'O', ar: 'الأكسجين', en: 'oxygen', neutrons: 8 },
  { z: 9, symbol: 'F', ar: 'الفلور', en: 'fluorine', neutrons: 10 },
  { z: 10, symbol: 'Ne', ar: 'النيون', en: 'neon', neutrons: 10 },
  { z: 11, symbol: 'Na', ar: 'الصوديوم', en: 'sodium', neutrons: 12 },
  { z: 12, symbol: 'Mg', ar: 'الماغنيسيوم', en: 'magnesium', neutrons: 12 },
  { z: 13, symbol: 'Al', ar: 'الألومنيوم', en: 'aluminium', neutrons: 14 },
  { z: 14, symbol: 'Si', ar: 'السيليكون', en: 'silicon', neutrons: 14 },
  { z: 15, symbol: 'P', ar: 'الفوسفور', en: 'phosphorus', neutrons: 16 },
  { z: 16, symbol: 'S', ar: 'الكبريت', en: 'sulfur', neutrons: 16 },
  { z: 17, symbol: 'Cl', ar: 'الكلور', en: 'chlorine', neutrons: 18 },
  { z: 18, symbol: 'Ar', ar: 'الأرجون', en: 'argon', neutrons: 22 },
  { z: 19, symbol: 'K', ar: 'البوتاسيوم', en: 'potassium', neutrons: 20 },
  { z: 20, symbol: 'Ca', ar: 'الكالسيوم', en: 'calcium', neutrons: 20 },
];

/** Electron shell capacities in the Bohr picture for Z up to 20: 2, 8, 8, 2. */
const SHELL_CAP = [2, 8, 8, 2];

/** Electrons per shell for an element: electronShells(11) is [2, 8, 1]. */
export function electronShells(z: number): number[] {
  const out: number[] = [];
  let left = z;
  for (const cap of SHELL_CAP) {
    if (left <= 0) break;
    const n = Math.min(cap, left);
    out.push(n);
    left -= n;
  }
  return out;
}

/** Bohr-model atom: protons red, neutrons grey, one ring per shell with its electrons. */
export function atomModel(el: Element): EduModel {
  const shells = electronShells(el.z);
  const A = el.z + el.neutrons;
  const nucR = 0.12 * Math.cbrt(A);
  const nr = A <= 4 ? 0.1 : 0.08;
  // Fibonacci-sphere layout; Bresenham pattern gives exactly Z protons.
  const nucleons = Array.from({ length: A }, (_, i) => {
    const rr = nucR * Math.cbrt((i + 0.5) / A);
    const y = 1 - (2 * (i + 0.5)) / A;
    const rad = Math.sqrt(Math.max(0, 1 - y * y));
    const th = i * 2.39996;
    const proton = Math.floor(((i + 1) * el.z) / A) > Math.floor((i * el.z) / A);
    const p: Vec3 = [rr * rad * Math.cos(th), rr * y, rr * rad * Math.sin(th)];
    return { p, proton };
  });
  const tilts: Mat4[] = shells.map((_, k) => mul(rotY(k * 2.1), rotX(k === 0 ? 0 : 1.1)));
  const radii = shells.map((_, k) => 0.8 + 0.55 * k);
  const parts: PartInfo[] = [{ id: 'protons', ar: 'البروتونات (شحنة موجبة)', en: 'protons' }];
  if (el.neutrons > 0) parts.push({ id: 'neutrons', ar: 'النيوترونات (متعادلة)', en: 'neutrons' });
  shells.forEach((_, k) => {
    parts.push({ id: `shell_${k + 1}`, ar: `المدار ${k + 1}`, en: `shell ${k + 1}` });
    parts.push({ id: `electrons_${k + 1}`, ar: `إلكترونات المدار ${k + 1}`, en: `electrons in shell ${k + 1}` });
  });
  const ar = el.ar.replace(/^ال/, '');
  return eduModel({
    id: `atom.${el.symbol}`,
    ar: `ذرة ${el.ar}`,
    en: `${el.en} atom`,
    group: 'atoms',
    kw: {
      en: ['atom', 'bohr model', 'electron shells', el.en, el.symbol.toLowerCase(), `${el.en} atom`],
      ar: ['ذرة', 'الذرة', 'نموذج بور', 'مدارات', 'إلكترونات', el.ar, ar, `ذرة ${ar}`],
    },
    parts,
    clips: [{ id: 'orbit', ar: 'دوران الإلكترونات', en: 'orbit' }],
    pitch: 0.3,
    shadow: false,
    radius: 2.7,
    ground: -2.4,
    build: (clip, t) => {
      const b = new SceneBuilder();
      nucleons.forEach((n) => ball(b, n.proton ? 'protons' : 'neutrons', n.proton ? '#ef4444' : '#9ca3af', n.p, nr, true));
      shells.forEach((count, k) => {
        ring(b, `shell_${k + 1}`, '#64748b', radii[k], 0.02, tilts[k]);
        const phase = clip === 'orbit' ? TAU * t * (k + 1) : 0;
        for (let j = 0; j < count; j++) {
          const a = (TAU * j) / count + phase + k * 0.4;
          const p = applyPoint(tilts[k], radii[k] * Math.cos(a), 0, radii[k] * Math.sin(a));
          ball(b, `electrons_${k + 1}`, '#38bdf8', p, 0.09, true);
        }
      });
      return b;
    },
  });
}
