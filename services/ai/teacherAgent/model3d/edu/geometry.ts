/**
 * Geometry models: basic solids, the five platonic solids (faces, edges and
 * vertices as named parts) and a cross-section cut through a cube and a sphere.
 */
import { Mat4, SceneBuilder, Vec3, addPoly, boxMesh, coneMesh, cross3, cylinderMesh, dot3, emptyMesh, mul, norm3, placeAt, prismMesh, pyramidMesh, scale3, sphereMesh, sub3, torusMesh, translation, rotX } from '../geom';
import { EduModel, ball, eduModel, stick } from './kit';

const PHI = (1 + Math.sqrt(5)) / 2;
const IPHI = 1 / PHI;

interface Solid {
  id: string;
  ar: string;
  en: string;
  verts: Vec3[];
  normals: Vec3[];
  kw: { en: string[]; ar: string[] };
}

const TETRA: Vec3[] = [
  [1, 1, 1],
  [1, -1, -1],
  [-1, 1, -1],
  [-1, -1, 1],
];
const OCTA: Vec3[] = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
];
const ICOSA: Vec3[] = [];
for (const s of [-1, 1]) {
  for (const t of [-1, 1]) {
    ICOSA.push([0, s, t * PHI], [s, t * PHI, 0], [t * PHI, 0, s]);
  }
}
const DODECA: Vec3[] = [];
for (const s of [-1, 1]) for (const t of [-1, 1]) for (const u of [-1, 1]) DODECA.push([s, t, u]);
for (const s of [-1, 1]) for (const t of [-1, 1]) {
  DODECA.push([0, s * IPHI, t * PHI], [s * IPHI, t * PHI, 0], [t * PHI, 0, s * IPHI]);
}
/** Face directions of the dodecahedron (the dual set, cyclic order of (0, phi, 1)). */
const ICOSA_DUAL: Vec3[] = [];
for (const s of [-1, 1]) for (const t of [-1, 1]) ICOSA_DUAL.push([0, s * PHI, t], [s * PHI, t, 0], [t, 0, s * PHI]);
const CUBE_V: Vec3[] = DODECA.slice(0, 8);
/** Face directions of the icosahedron: the 8 cube corners plus the cyclic (0, phi, 1/phi) family. */
const ICOSA_FACE_DIRS: Vec3[] = [...CUBE_V];
for (const s of [-1, 1]) for (const t of [-1, 1]) ICOSA_FACE_DIRS.push([0, s * PHI, t * IPHI], [t * IPHI, 0, s * PHI], [s * PHI, t * IPHI, 0]);
const CUBE_N: Vec3[] = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
];

export const SOLIDS: Solid[] = [
  {
    id: 'solid.tetrahedron',
    ar: 'رباعي الأوجه (الهرم المنتظم)',
    en: 'tetrahedron',
    verts: TETRA,
    normals: TETRA.map((v) => scale3(v, -1)),
    kw: { en: ['tetrahedron', 'platonic solid', '4 faces', 'solid'], ar: ['رباعي الأوجه', 'رباعي الوجوه', 'مجسم', 'مجسمات', 'متعدد الأوجه', 'أفلاطوني'] },
  },
  {
    id: 'solid.octahedron',
    ar: 'ثماني الأوجه',
    en: 'octahedron',
    verts: OCTA,
    normals: [-1, 1].flatMap((a) => [-1, 1].flatMap((b) => [-1, 1].map((c) => [a, b, c] as Vec3))),
    kw: { en: ['octahedron', 'platonic solid', '8 faces', 'solid'], ar: ['ثماني الأوجه', 'ثماني الوجوه', 'مجسم', 'مجسمات', 'أفلاطوني'] },
  },
  {
    id: 'solid.icosahedron',
    ar: 'عشريني الأوجه',
    en: 'icosahedron',
    verts: ICOSA,
    normals: ICOSA_FACE_DIRS,
    kw: { en: ['icosahedron', 'platonic solid', '20 faces', 'solid'], ar: ['عشريني الأوجه', 'عشريني الوجوه', 'مجسم', 'مجسمات', 'أفلاطوني'] },
  },
  {
    id: 'solid.dodecahedron',
    ar: 'اثنا عشري الأوجه',
    en: 'dodecahedron',
    verts: DODECA,
    normals: ICOSA_DUAL,
    kw: { en: ['dodecahedron', 'platonic solid', '12 faces', 'solid'], ar: ['اثنا عشري الأوجه', 'اثني عشر وجها', 'مجسم', 'مجسمات', 'أفلاطوني'] },
  },
  {
    id: 'solid.cube',
    ar: 'المكعب',
    en: 'cube',
    verts: CUBE_V,
    normals: CUBE_N,
    kw: { en: ['cube', 'platonic solid', '6 faces', 'box', 'solid'], ar: ['مكعب', 'المكعب', 'مجسم', 'مجسمات', 'أفلاطوني'] },
  },
];

/** Face polygon for a normal: the vertices that reach the maximum dot product, ordered counter-clockwise seen from outside. */
export function facesOf(s: Solid): Vec3[][] {
  const out: Vec3[][] = [];
  for (const raw of s.normals) {
    const n = norm3(raw);
    const d = s.verts.map((v) => dot3(v, n));
    const mx = Math.max(...d);
    const face = s.verts.filter((_, i) => mx - d[i] < 1e-6);
    if (face.length < 3) continue;
    const c: Vec3 = face.reduce((a, p) => [a[0] + p[0] / face.length, a[1] + p[1] / face.length, a[2] + p[2] / face.length], [0, 0, 0] as Vec3);
    const u = norm3(sub3(face[0], c));
    const w = norm3(cross3(n, u));
    const ang = (p: Vec3): number => Math.atan2(dot3(sub3(p, c), w), dot3(sub3(p, c), u));
    out.push([...face].sort((a, b) => ang(a) - ang(b)));
  }
  return out;
}

function solidModel(s: Solid): EduModel {
  const faces = facesOf(s);
  return eduModel({
    id: s.id,
    ar: s.ar,
    en: s.en,
    group: 'geometry',
    kw: s.kw,
    parts: [
      { id: 'faces', ar: 'الأوجه', en: 'faces' },
      { id: 'edges', ar: 'الأحرف (الحواف)', en: 'edges' },
      { id: 'vertices', ar: 'الرؤوس', en: 'vertices' },
    ],
    pitch: 0.3,
    shadow: false,
    radius: 2.2,
    ground: -1.8,
    build: () => {
      const b = new SceneBuilder();
      const m = emptyMesh();
      faces.forEach((f) => addPoly(m, f.map((p) => scale3(p, 0.7))));
      b.add('faces', '#38bdf8', m, placeAt([0, 0, 0], 1));
      const seen = new Set<string>();
      for (const f of faces) {
        for (let i = 0; i < f.length; i++) {
          const p = scale3(f[i], 0.7);
          const q = scale3(f[(i + 1) % f.length], 0.7);
          const key = [p, q].map((v) => v.map((x) => x.toFixed(3)).join(',')).sort().join('|');
          if (seen.has(key)) continue;
          seen.add(key);
          stick(b, 'edges', '#1e293b', p, q, 0.025);
        }
      }
      for (const v of s.verts) ball(b, 'vertices', '#f8fafc', scale3(v, 0.7), 0.06);
      return b;
    },
  });
}

function simple(id: string, ar: string, en: string, part: string | string[], kw: { en: string[]; ar: string[] }, build: (b: SceneBuilder) => void, radius = 2.2): EduModel {
  return eduModel({
    id,
    ar,
    en,
    group: 'geometry',
    kw,
    parts: (Array.isArray(part) ? part : [part]).map((p) => ({
      id: p,
      ar: p === 'cross_section' ? 'مستوى القطع' : 'الشكل',
      en: p === 'cross_section' ? 'cut plane' : 'shape',
    })),
    pitch: 0.3,
    shadow: false,
    radius,
    ground: -1.6,
    build: () => {
      const b = new SceneBuilder();
      build(b);
      return b;
    },
  });
}

const T = (x: number, y: number, z: number): Mat4 => translation(x, y, z);

export const SOLID_MODELS: EduModel[] = SOLIDS.map(solidModel);

export const BASIC_SHAPES: EduModel[] = [
  simple('shape.cube', 'المكعب (شكل ثلاثي الأبعاد)', 'cube shape', 'shape', { en: ['cube', 'box', 'volume'], ar: ['مكعب', 'صندوق', 'حجم'] }, (b) => b.add('shape', '#38bdf8', boxMesh(1.2, 1.2, 1.2), IDENTITY_M)),
  simple('shape.sphere', 'الكرة', 'sphere', 'shape', { en: ['sphere', 'ball', 'globe'], ar: ['كرة', 'الكرة', 'كروي'] }, (b) => b.add('shape', '#f97316', sphereMesh(32, 20), IDENTITY_M)),
  simple('shape.cylinder', 'الأسطوانة', 'cylinder', 'shape', { en: ['cylinder', 'tube'], ar: ['أسطوانة', 'اسطوانة', 'الأسطوانة', 'مستطيل دائري'] }, (b) => b.add('shape', '#22c55e', cylinderMesh(32), placeAt([0, 0, 0], 1))),
  simple('shape.cone', 'المخروط', 'cone', 'shape', { en: ['cone', 'funnel'], ar: ['مخروط', 'المخروط'] }, (b) => b.add('shape', '#eab308', coneMesh(32), placeAt([0, 0, 0], 1))),
  simple('shape.pyramid', 'الهرم', 'square pyramid', 'shape', { en: ['pyramid', 'square pyramid'], ar: ['هرم', 'الهرم', 'هرم رباعي'] }, (b) => b.add('shape', '#a855f7', pyramidMesh(4), placeAt([0, 0, 0], 1))),
  simple('shape.prism', 'المنشور السداسي', 'hexagonal prism', 'shape', { en: ['prism', 'hexagonal prism'], ar: ['منشور', 'المنشور', 'منشور سداسي'] }, (b) => b.add('shape', '#ec4899', prismMesh(6), placeAt([0, 0, 0], 1))),
  simple('shape.torus', 'الحلقة (التورس)', 'torus', 'shape', { en: ['torus', 'donut', 'ring'], ar: ['حلقة', 'تورس', 'دونات'] }, (b) => b.add('shape', '#14b8a6', torusMesh(1, 0.35, 48, 16), IDENTITY_M)),
  simple(
    'geometry.cross_section',
    'المقطع العرضي للمكعب والكرة',
    'cross-section of a cube and a sphere',
    ['solid', 'cross_section'],
    { en: ['cross section', 'slice', 'cut', 'plane'], ar: ['مقطع عرضي', 'مقطع', 'قطع', 'شريحة'] },
    (b) => {
      b.add('solid', '#cbd5e1', boxMesh(1.2, 1.2, 1.2), T(-1.1, 0, 0));
      b.add('solid', '#cbd5e1', sphereMesh(32, 20), T(1.1, 0, 0));
      b.add('cross_section', '#ef4444', boxMesh(2.9, 0.03, 1.4), T(0, 0.35, 0));
      b.add('cross_section', '#ef4444', boxMesh(0.03, 0.03, 0.03), T(0, 0, 0));
    },
  ),
];

const IDENTITY_M: Mat4 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
