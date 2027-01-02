/**
 * Procedural model library. Every model is built from code (no files), so the
 * engine works offline. Animation clips use integer angular speeds, so the last
 * frame joins the first frame without a jump.
 */
import { EDU_MODELS } from './edu/index';
import {
  IDENTITY,
  Mat4,
  MeshData,
  Scene,
  SceneBuilder,
  Vec3,
  addPoly,
  applyPoint,
  bondMatrix,
  boxMesh,
  coneMesh,
  cylinderMesh,
  emptyMesh,
  mul,
  placeAt,
  prismMesh,
  pyramidMesh,
  rotX,
  rotY,
  rotZ,
  scaling,
  sphereMesh,
  torusMesh,
  translation,
} from './geom';

export interface PartInfo {
  id: string;
  ar: string;
  en: string;
}

export interface ClipInfo {
  id: string;
  ar: string;
  en: string;
}

export interface ModelDef {
  id: string;
  ar: string;
  en: string;
  parts: PartInfo[];
  clips: ClipInfo[];
  /** Camera pitch in radians (positive looks down). */
  pitch: number;
  shadow: boolean;
  /** Fixed radius for the whole model, including animation travel. */
  radius: number;
  ground: number;
  center: Vec3;
  build: (clip: string | null, t: number) => SceneBuilder;
}

/** Yaw used by animation clips: fixed, so the motion stays readable. */
export const CLIP_YAW = 0.5;

const TAU = Math.PI * 2;
const SPHERE_LO = sphereMesh(12, 8);
const SPHERE_MID = sphereMesh(18, 12);
const CYL = cylinderMesh(14);
const RING_THIN = torusMesh(1, 0.02, 48, 6);

function sphereAt(b: SceneBuilder, part: string, color: string, pos: Vec3, r: number, lo = false): void {
  b.add(part, color, lo ? SPHERE_LO : SPHERE_MID, placeAt(pos, r));
}

function bond(b: SceneBuilder, part: string, p0: Vec3, p1: Vec3, r = 0.1): void {
  b.add(part, '#94a3b8', CYL, bondMatrix(p0, p1, r));
}

function ring(b: SceneBuilder, part: string, color: string, R: number, r: number, m: Mat4): void {
  b.add(part, color, R === 1 && r === 0.02 ? RING_THIN : torusMesh(R, r, 48, 8), m);
}

// ---------- solids ----------

function solid(id: string, ar: string, en: string, mesh: () => MeshData, color: string): ModelDef {
  const mesh0 = mesh();
  return {
    id,
    ar,
    en,
    parts: [{ id: 'body', ar: 'الجسم', en: 'body' }],
    clips: [],
    pitch: 0.35,
    shadow: true,
    radius: 1.15,
    ground: -0.62,
    center: [0, 0, 0],
    build: () => {
      const b = new SceneBuilder();
      b.add('body', color, mesh0, scaling(1, 1, 1));
      return b;
    },
  };
}

function cubeModel(): ModelDef {
  const faces: { id: string; ar: string; color: string; n: Vec3 }[] = [
    { id: 'face_front', ar: 'الوش الأمامي', color: '#ef4444', n: [0, 0, 1] },
    { id: 'face_top', ar: 'السطح العلوي', color: '#22c55e', n: [0, 1, 0] },
    { id: 'face_right', ar: 'الجنب اليمين', color: '#3b82f6', n: [1, 0, 0] },
    { id: 'face_back', ar: 'الوش الخلفي', color: '#eab308', n: [0, 0, -1] },
    { id: 'face_left', ar: 'الجنب الشمال', color: '#a855f7', n: [-1, 0, 0] },
    { id: 'face_bottom', ar: 'السطح السفلي', color: '#14b8a6', n: [0, -1, 0] },
  ];
  const h = 0.7;
  const quadFor = (n: Vec3): Vec3[] => {
    // Corners of the face with normal n, in the order that keeps it convex.
    const [nx, ny, nz] = n;
    if (nz !== 0) {
      const z = nz * h;
      return [[-h, -h, z], [h, -h, z], [h, h, z], [-h, h, z]];
    }
    if (nx !== 0) {
      const x = nx * h;
      return [[x, -h, -h], [x, -h, h], [x, h, h], [x, h, -h]];
    }
    const y = ny * h;
    return [[-h, y, -h], [-h, y, h], [h, y, h], [h, y, -h]];
  };
  return {
    id: 'cube',
    ar: 'مكعب',
    en: 'cube',
    parts: faces.map((f) => ({ id: f.id, ar: f.ar, en: f.id })),
    clips: [{ id: 'explode', ar: 'تفكيك الأوجه', en: 'explode' }],
    pitch: 0.35,
    shadow: true,
    radius: 1.45,
    ground: -0.75,
    center: [0, 0, 0],
    build: (clip, t) => {
      const b = new SceneBuilder();
      const e = clip === 'explode' ? 0.3 * (1 - Math.cos(TAU * t)) / 2 : 0;
      for (const f of faces) {
        const m = emptyMesh();
        const off: Vec3 = [f.n[0] * e, f.n[1] * e, f.n[2] * e];
        addPoly(m, quadFor(f.n).map((p) => [p[0] + off[0], p[1] + off[1], p[2] + off[2]] as Vec3));
        b.add(f.id, f.color, m);
      }
      return b;
    },
  };
}

// ---------- molecules ----------

function waterModel(): ModelDef {
  const bl = 1;
  const hx = bl * 0.79;
  const hy = -bl * 0.61;
  return {
    id: 'water',
    ar: 'جزيء الماء',
    en: 'water',
    parts: [
      { id: 'oxygen', ar: 'ذرة الأكسجين', en: 'oxygen' },
      { id: 'hydrogen_1', ar: 'ذرة الهيدروجين', en: 'hydrogen' },
      { id: 'hydrogen_2', ar: 'ذرة هيدروجين ثانية', en: 'hydrogen' },
      { id: 'bond_1', ar: 'الرابطة', en: 'bond' },
      { id: 'bond_2', ar: 'الرابطة الثانية', en: 'bond' },
    ],
    clips: [{ id: 'vibrate', ar: 'اهتزاز', en: 'vibrate' }],
    pitch: 0.2,
    shadow: true,
    radius: 1.3,
    ground: -1.0,
    center: [0, -0.2, 0],
    build: (clip, t) => {
      const s = clip === 'vibrate' ? 0.06 * Math.sin(TAU * t) : 0;
      const h1: Vec3 = [hx * (1 + s), hy * (1 + s), 0];
      const h2: Vec3 = [-hx * (1 + s), hy * (1 + s), 0];
      const o: Vec3 = [0, 0, 0];
      const b = new SceneBuilder();
      sphereAt(b, 'oxygen', '#ef4444', o, 0.5);
      sphereAt(b, 'hydrogen_1', '#f1f5f9', h1, 0.3);
      sphereAt(b, 'hydrogen_2', '#f1f5f9', h2, 0.3);
      b.add('bond_1', '#94a3b8', CYL, bondMatrix(o, h1, 0.1));
      b.add('bond_2', '#94a3b8', CYL, bondMatrix(o, h2, 0.1));
      return b;
    },
  };
}

function co2Model(): ModelDef {
  return {
    id: 'co2',
    ar: 'جزيء ثاني أكسيد الكربون',
    en: 'co2',
    parts: [
      { id: 'carbon', ar: 'ذرة الكربون', en: 'carbon' },
      { id: 'oxygen_1', ar: 'ذرة الأكسجين الأولى', en: 'oxygen' },
      { id: 'oxygen_2', ar: 'ذرة الأكسجين الثانية', en: 'oxygen' },
      { id: 'bonds', ar: 'الروابط', en: 'bonds' },
    ],
    clips: [{ id: 'vibrate', ar: 'اهتزاز', en: 'vibrate' }],
    pitch: 0.2,
    shadow: true,
    radius: 1.7,
    ground: -0.8,
    center: [0, 0, 0],
    build: (clip, t) => {
      const s = clip === 'vibrate' ? 0.1 * Math.sin(TAU * t) : 0;
      const c: Vec3 = [0, 0, 0];
      const o1: Vec3 = [-1.2 - s, 0, 0];
      const o2: Vec3 = [1.2 + s, 0, 0];
      const b = new SceneBuilder();
      sphereAt(b, 'carbon', '#374151', c, 0.4);
      sphereAt(b, 'oxygen_1', '#ef4444', o1, 0.34);
      sphereAt(b, 'oxygen_2', '#ef4444', o2, 0.34);
      b.add('bonds', '#94a3b8', CYL, bondMatrix(c, o1, 0.09));
      b.add('bonds', '#94a3b8', CYL, bondMatrix(c, o2, 0.09));
      return b;
    },
  };
}

function methaneModel(): ModelDef {
  const dirs: Vec3[] = [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]];
  return {
    id: 'methane',
    ar: 'جزيء الميثان',
    en: 'methane',
    parts: [
      { id: 'carbon', ar: 'ذرة الكربون', en: 'carbon' },
      { id: 'hydrogens', ar: 'ذرات الهيدروجين', en: 'hydrogen' },
      { id: 'bonds', ar: 'الروابط', en: 'bonds' },
    ],
    clips: [],
    pitch: 0.25,
    shadow: true,
    radius: 1.3,
    ground: -1.0,
    center: [0, 0, 0],
    build: () => {
      const b = new SceneBuilder();
      const c: Vec3 = [0, 0, 0];
      sphereAt(b, 'carbon', '#374151', c, 0.45);
      for (const d of dirs) {
        const p: Vec3 = [d[0] * 0.6, d[1] * 0.6, d[2] * 0.6];
        sphereAt(b, 'hydrogens', '#f1f5f9', p, 0.28);
        b.add('bonds', '#94a3b8', CYL, bondMatrix(c, p, 0.08));
      }
      return b;
    },
  };
}

// ---------- science ----------

function atomModel(): ModelDef {
  const tilts: Mat4[] = [IDENTITY, mul(rotZ(Math.PI / 3), rotX(Math.PI / 3)), mul(rotZ(-Math.PI / 3), rotX(-Math.PI / 3))];
  return {
    id: 'atom',
    ar: 'الذرة',
    en: 'atom',
    parts: [
      { id: 'nucleus', ar: 'النواة', en: 'nucleus' },
      { id: 'orbits', ar: 'مدارات الإلكترونات', en: 'orbits' },
      { id: 'electrons', ar: 'الإلكترونات', en: 'electrons' },
    ],
    clips: [{ id: 'orbit', ar: 'دوران الإلكترونات', en: 'orbit' }],
    pitch: 0.3,
    shadow: false,
    radius: 1.45,
    ground: -1.5,
    center: [0, 0, 0],
    build: (clip, t) => {
      const b = new SceneBuilder();
      const nuc: Vec3[] = [[0.12, 0.08, 0], [-0.12, -0.06, 0.08], [0.02, -0.12, -0.1], [-0.1, 0.1, -0.1]];
      nuc.forEach((p, i) => sphereAt(b, 'nucleus', i % 2 ? '#94a3b8' : '#ef4444', p, 0.16));
      for (const m of tilts) ring(b, 'orbits', '#64748b', 1.2, 0.02, m);
      tilts.forEach((m, i) => {
        const k = clip === 'orbit' ? 1 : 0;
        const a = TAU * k * t + i * 2.1;
        const p = applyPoint(m, Math.cos(a) * 1.2, 0, Math.sin(a) * 1.2);
        sphereAt(b, 'electrons', '#38bdf8', p, 0.1);
      });
      return b;
    },
  };
}

function dnaModel(): ModelDef {
  const steps = 20;
  return {
    id: 'dna',
    ar: 'الحمض النووي',
    en: 'dna',
    parts: [
      { id: 'strand_a', ar: 'الشريط الأول', en: 'strand_a' },
      { id: 'strand_b', ar: 'الشريط الثاني', en: 'strand_b' },
      { id: 'base_pairs', ar: 'أزواج القواعد', en: 'base_pairs' },
    ],
    clips: [{ id: 'twist', ar: 'لف الحلزون', en: 'twist' }],
    pitch: 0.12,
    shadow: true,
    radius: 2.1,
    ground: -2.1,
    center: [0, 0, 0],
    build: (clip, t) => {
      const b = new SceneBuilder();
      const phase = clip === 'twist' ? TAU * t : 0;
      const colors = ['#ef4444', '#22c55e', '#eab308', '#3b82f6'];
      for (let i = 0; i < steps; i++) {
        const th = i * 0.6 + phase;
        const y = (i - (steps - 1) / 2) * 0.19;
        const a: Vec3 = [0.8 * Math.cos(th), y, 0.8 * Math.sin(th)];
        const c: Vec3 = [0.8 * Math.cos(th + Math.PI), y, 0.8 * Math.sin(th + Math.PI)];
        sphereAt(b, 'strand_a', '#f97316', a, 0.13, true);
        sphereAt(b, 'strand_b', '#38bdf8', c, 0.13, true);
        const mid: Vec3 = [(a[0] + c[0]) / 2, y, (a[2] + c[2]) / 2];
        const col = colors[i % colors.length] ?? '#a3a3a3';
        b.add('base_pairs', col, CYL, bondMatrix(a, mid, 0.04));
        b.add('base_pairs', colors[(i + 2) % colors.length] ?? '#a3a3a3', CYL, bondMatrix(mid, c, 0.04));
      }
      return b;
    },
  };
}

function cellModel(): ModelDef {
  return {
    id: 'cell',
    ar: 'الخلية الحيوانية',
    en: 'cell',
    parts: [
      { id: 'membrane', ar: 'الغشاء الخلوي', en: 'membrane' },
      { id: 'nucleus', ar: 'النواة', en: 'nucleus' },
      { id: 'mitochondria', ar: 'الميتوكوندريا', en: 'mitochondria' },
      { id: 'vacuole', ar: 'الفجوة', en: 'vacuole' },
      { id: 'er', ar: 'الشبكة الإندوبلازمية', en: 'er' },
    ],
    clips: [{ id: 'spin_organelles', ar: 'دوران العضيات', en: 'spin_organelles' }],
    pitch: 0.3,
    shadow: true,
    radius: 1.7,
    ground: -1.7,
    center: [0, 0, 0],
    build: (clip, t) => {
      const b = new SceneBuilder();
      b.add('membrane', '#fde68a', sphereMesh(26, 16, 0.9, TAU), mul(rotY(Math.PI / 2), scaling(1.6, 1.6, 1.6)));
      sphereAt(b, 'nucleus', '#818cf8', [0.2, 0.1, 0], 0.6);
      const spin = clip === 'spin_organelles' ? TAU * t : 0;
      const mito: Vec3[] = [[-0.7, 0.4, 0.2], [0.5, -0.5, -0.4]];
      mito.forEach((p, i) => {
        const m = mul(translation(p[0], p[1], p[2]), mul(rotY(spin * (i + 1)), mul(rotZ(0.6), scaling(0.36, 0.16, 0.16))));
        b.add('mitochondria', '#f97316', CYL, m);
      });
      sphereAt(b, 'vacuole', '#7dd3fc', [0.55, -0.7, 0.45], 0.3);
      ring(b, 'er', '#fb7185', 0.42, 0.08, mul(translation(-0.5, -0.2, -0.5), rotX(0.6)));
      return b;
    },
  };
}

function solarModel(): ModelDef {
  const planets = [
    { r: 1.0, s: 0.12, color: '#a8a29e', k: 4, off: 0 },
    { r: 1.5, s: 0.16, color: '#f59e0b', k: 3, off: 1.0 },
    { r: 2.1, s: 0.14, color: '#3b82f6', k: 2, off: 2.0 },
    { r: 2.8, s: 0.2, color: '#f97316', k: 1, off: 3.0 },
  ];
  return {
    id: 'solar',
    ar: 'النظام الشمسي',
    en: 'solar',
    parts: [
      { id: 'sun', ar: 'الشمس', en: 'sun' },
      { id: 'planets', ar: 'الكواكب', en: 'planets' },
      { id: 'orbits', ar: 'مدارات الكواكب', en: 'orbits' },
    ],
    clips: [{ id: 'orbit', ar: 'دوران الكواكب', en: 'orbit' }],
    pitch: 0.8,
    shadow: false,
    radius: 3.0,
    ground: -1.6,
    center: [0, 0, 0],
    build: (clip, t) => {
      const b = new SceneBuilder();
      sphereAt(b, 'sun', '#fbbf24', [0, 0, 0], 0.45);
      for (const p of planets) ring(b, 'orbits', '#475569', p.r, 0.012, IDENTITY);
      for (const p of planets) {
        const a = clip === 'orbit' ? TAU * p.k * t + p.off : p.off;
        sphereAt(b, 'planets', p.color, [p.r * Math.cos(a), 0, p.r * Math.sin(a)], p.s);
      }
      return b;
    },
  };
}

function earthModel(): ModelDef {
  const mesh = sphereMesh(28, 18);
  const col: number[] = [];
  for (let i = 0; i < mesh.pos.length; i += 3) {
    const x = mesh.pos[i] ?? 0;
    const y = mesh.pos[i + 1] ?? 0;
    const z = mesh.pos[i + 2] ?? 0;
    const land = Math.sin(3 * x + 1.3) * Math.cos(2 * y) + Math.cos(2.7 * z + 0.4 * x) > 0.35;
    if (land) col.push(0.32, 0.7, 0.36);
    else col.push(0.16, 0.42, 0.86);
  }
  const earth: MeshData = { ...mesh, col };
  return {
    id: 'earth',
    ar: 'الأرض',
    en: 'earth',
    parts: [{ id: 'globe', ar: 'الكرة الأرضية', en: 'globe' }],
    clips: [{ id: 'spin', ar: 'الدوران حول محورها', en: 'spin' }],
    pitch: 0.25,
    shadow: true,
    radius: 1.1,
    ground: -1.1,
    center: [0, 0, 0],
    build: (clip, t) => {
      const b = new SceneBuilder();
      const spin = clip === 'spin' ? TAU * t : 0;
      const m = mul(rotZ((23.4 * Math.PI) / 180), rotY(spin));
      b.add('globe', '#ffffff', earth, m);
      return b;
    },
  };
}

// ---------- everyday ----------

function houseModel(): ModelDef {
  return {
    id: 'house',
    ar: 'البيت',
    en: 'house',
    parts: [
      { id: 'walls', ar: 'الحيطان', en: 'walls' },
      { id: 'roof', ar: 'السقف', en: 'roof' },
      { id: 'door', ar: 'الباب', en: 'door' },
      { id: 'window_1', ar: 'الشباك الأول', en: 'window' },
      { id: 'window_2', ar: 'الشباك التاني', en: 'window' },
      { id: 'chimney', ar: 'المدخنة', en: 'chimney' },
    ],
    clips: [{ id: 'open', ar: 'فتح الباب', en: 'open' }],
    pitch: 0.3,
    shadow: true,
    radius: 1.9,
    ground: -0.55,
    center: [0, 0.45, 0],
    build: (clip, t) => {
      const b = new SceneBuilder();
      b.add('walls', '#fde68a', boxMesh(1.4, 1.0, 1.2));
      const roof = mul(translation(0, 0.95, 0), mul(rotX(-Math.PI / 2), scaling(1.0, 1.6, 0.9)));
      b.add('roof', '#dc2626', prismMesh(3), roof);
      const angle = clip === 'open' ? (0.9 * (1 - Math.cos(TAU * t))) / 2 : 0;
      const door = mul(translation(0.1, -0.2, 0.61), mul(rotY(-angle), translation(0.15, 0, 0)));
      b.add('door', '#92400e', boxMesh(0.3, 0.6, 0.05), door);
      b.add('window_1', '#7dd3fc', boxMesh(0.3, 0.3, 0.05), translation(-0.4, 0.15, 0.61));
      b.add('window_2', '#7dd3fc', boxMesh(0.3, 0.3, 0.05), translation(-0.4, 0.15, -0.61));
      b.add('chimney', '#78716c', boxMesh(0.2, 0.6, 0.2), translation(0.45, 1.3, -0.2));
      return b;
    },
  };
}

function pendulumModel(): ModelDef {
  return {
    id: 'pendulum',
    ar: 'البندول',
    en: 'pendulum',
    parts: [
      { id: 'base', ar: 'القاعدة', en: 'base' },
      { id: 'pillar', ar: 'العمود', en: 'pillar' },
      { id: 'rod', ar: 'الخيط', en: 'rod' },
      { id: 'bob', ar: 'الثقل', en: 'bob' },
    ],
    clips: [{ id: 'swing', ar: 'تأرجح', en: 'swing' }],
    pitch: 0.2,
    shadow: true,
    radius: 1.7,
    ground: -1.0,
    center: [0, -0.1, 0],
    build: (clip, t) => {
      const b = new SceneBuilder();
      b.add('base', '#64748b', boxMesh(1.2, 0.12, 0.6), translation(0, -0.95, 0));
      b.add('pillar', '#94a3b8', CYL, mul(translation(0, 0, 0), scaling(0.05, 1.9, 0.05)));
      const pivot: Vec3 = [0, 0.95, 0];
      const th = clip === 'swing' ? 0.5 * Math.sin(TAU * t) : 0.2;
      const L = 1.4;
      const bobC: Vec3 = [pivot[0] + Math.sin(th) * L, pivot[1] - Math.cos(th) * L, 0];
      sphereAt(b, 'pillar', '#cbd5e1', pivot, 0.08);
      b.add('rod', '#e2e8f0', CYL, bondMatrix(pivot, bobC, 0.02));
      sphereAt(b, 'bob', '#f43f5e', bobC, 0.22);
      return b;
    },
  };
}

// ---------- plain solids ----------

const solids: ModelDef[] = [
  cubeModel(),
  solid('prism', 'منشور ثلاثي', 'prism', () => prismMesh(3), '#f59e0b'),
  solid('pyramid', 'هرم رباعي', 'pyramid', () => pyramidMesh(4), '#8b5cf6'),
  solid('cylinder', 'أسطوانة', 'cylinder', () => cylinderMesh(24), '#06b6d4'),
  solid('cone', 'مخروط', 'cone', () => coneMesh(24), '#f43f5e'),
  solid('sphere', 'كرة', 'sphere', () => sphereMesh(24, 16), '#84cc16'),
  solid('torus', 'حلقة (دونات)', 'torus', () => torusMesh(0.9, 0.35, 32, 16), '#e879f9'),
];

// ---------- gears ----------

function gearModel(): ModelDef {
  return {
    id: 'gear',
    ar: 'تُرسان متشابكان',
    en: 'gears',
    parts: [
      { id: 'gear_big', ar: 'الترس الكبير', en: 'big gear' },
      { id: 'gear_small', ar: 'الترس الصغير', en: 'small gear' },
    ],
    clips: [{ id: 'spin', ar: 'دوران التروس', en: 'spin' }],
    pitch: 0.5,
    shadow: true,
    radius: 1.4,
    ground: -0.4,
    center: [0, 0, 0],
    build: () => {
      const b = new SceneBuilder();
      b.add('gear_big', '#f59e0b', cylinderMesh(24), mul(translation(-0.72, 0, 0), scaling(0.95, 0.15, 0.95)));
      b.add('gear_small', '#38bdf8', cylinderMesh(16), mul(translation(0.72, 0, 0), scaling(0.5, 0.15, 0.5)));
      return b;
    },
  };
}

export const MODELS: ModelDef[] = [
  ...solids,
  waterModel(),
  co2Model(),
  methaneModel(),
  atomModel(),
  dnaModel(),
  cellModel(),
  solarModel(),
  earthModel(),
  houseModel(),
  pendulumModel(),
  gearModel(),
  ...EDU_MODELS,
];

/**
 * Models the agent designed with the model tools. They join MODELS so the
 * resolver and the board renderer find them by id, like the built-in ones.
 * Only design.ts calls this; ids always start with "d_".
 */
export function registerDesignedModel(def: ModelDef): void {
  if (!def.id.startsWith('d_')) throw new Error('designed model ids start with d_');
  const i = MODELS.findIndex((m) => m.id === def.id);
  if (i >= 0) MODELS[i] = def;
  else MODELS.push(def);
}

export function getModel(id: string): ModelDef | undefined {
  return MODELS.find((m) => m.id === id);
}

/** Builds the scene for one model at phase t (0..1, last frame excluded). */
export function buildScene(def: ModelDef, clip: string | null, t: number): Scene {
  const b = def.build(clip, t);
  return {
    objects: b.objects,
    center: def.center,
    radius: def.radius,
    ground: def.ground,
    shadow: def.shadow,
  };
}

/** Yaw and pitch for frame i of N: turntable for plain models, fixed yaw for clips. */
export function frameCamera(def: ModelDef, clip: string | null, i: number, n: number): { yaw: number; pitch: number } {
  const yaw = clip ? CLIP_YAW : TAU * (i / n);
  return { yaw, pitch: def.pitch };
}

/** Phase for frame i of N. Clips loop; turntable phase is only used by clips. */
export function framePhase(i: number, n: number): number {
  return i / n;
}

export { mul, scaling, IDENTITY };
