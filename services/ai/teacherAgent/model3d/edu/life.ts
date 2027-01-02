/**
 * Biology models: DNA double helix (base pairs coloured by base) and cut-away
 * animal and plant cells. Organelles are separate named parts.
 */
import { IDENTITY, Mat4, SceneBuilder, Vec3, applyPoint, mul, placeAt, rotY, rotZ, rotX, sphereMesh, translation } from '../geom';
import type { PartInfo } from '../models';
import { EduModel, TAU, ball, ellipsoid, eduModel, ring, rnd, stick } from './kit';

const BASES: Record<string, { part: string; ar: string; en: string; color: string }> = {
  A: { part: 'adenine', ar: 'الأدينين (A)', en: 'adenine (A)', color: '#22c55e' },
  T: { part: 'thymine', ar: 'الثايمين (T)', en: 'thymine (T)', color: '#ef4444' },
  G: { part: 'guanine', ar: 'الجوانين (G)', en: 'guanine (G)', color: '#eab308' },
  C: { part: 'cytosine', ar: 'السيتوزين (C)', en: 'cytosine (C)', color: '#3b82f6' },
};

const DNA_PAIRS = ['AT', 'GC', 'TA', 'CG', 'AT', 'GC', 'TA', 'CG', 'AT', 'GC', 'TA', 'CG'];

export const DNA_MODEL: EduModel = eduModel({
  id: 'dna.helix',
  ar: 'حمض الدنا (الحلزون المزدوج)',
  en: 'DNA double helix',
  group: 'biology',
  kw: {
    en: ['DNA', 'double helix', 'base pairs', 'genetics', 'adenine', 'thymine', 'guanine', 'cytosine'],
    ar: ['دنا', 'الدنا', 'حمض نووي', 'الحمض النووي', 'حلزون', 'الحلزون المزدوج', 'أزواج القواعد', 'وراثة', 'جينات'],
  },
  parts: [
    { id: 'backbone_a', ar: 'الشريط الأول (سكر وفوسفات)', en: 'backbone strand 1' },
    { id: 'backbone_b', ar: 'الشريط الثاني (سكر وفوسفات)', en: 'backbone strand 2' },
    ...Object.values(BASES).map((x) => ({ id: x.part, ar: x.ar, en: x.en })),
  ],
  clips: [{ id: 'twist', ar: 'لف الحلزون', en: 'twist' }],
  pitch: 0.15,
  shadow: false,
  radius: 2.3,
  ground: -2.1,
  build: (clip, t) => {
    const b = new SceneBuilder();
    const R = 1.0;
    const RISE = 0.32;
    const N = DNA_PAIRS.length;
    const rot = rotY(clip === 'twist' ? TAU * t : 0);
    const P = (x: number, y: number, z: number): Vec3 => applyPoint(rot, x, y, z);
    let prevA: Vec3 | null = null;
    let prevB: Vec3 | null = null;
    for (let i = 0; i < N; i++) {
      const th = i * 0.6;
      const y = (i - (N - 1) / 2) * RISE;
      const pa = P(R * Math.cos(th), y, R * Math.sin(th));
      const pb = P(R * Math.cos(th + Math.PI), y, R * Math.sin(th + Math.PI));
      const mid = P(0, y, 0);
      const A = BASES[DNA_PAIRS[i][0]];
      const B = BASES[DNA_PAIRS[i][1]];
      stick(b, A.part, A.color, pa, mid, 0.07);
      stick(b, B.part, B.color, mid, pb, 0.07);
      ball(b, 'backbone_a', '#e2e8f0', pa, 0.16);
      ball(b, 'backbone_b', '#cbd5e1', pb, 0.16);
      if (prevA) stick(b, 'backbone_a', '#e2e8f0', prevA, pa, 0.07);
      if (prevB) stick(b, 'backbone_b', '#cbd5e1', prevB, pb, 0.07);
      prevA = pa;
      prevB = pb;
    }
    return b;
  },
});

// A 3/4 sphere (one quarter left open) so the organelles inside are visible: the cut-away look.
const WEDGE = sphereMesh(36, 24, 0, Math.PI * 1.5);

function cellModel(kind: 'animal' | 'plant'): EduModel {
  const plant = kind === 'plant';
  const parts: PartInfo[] = [
    { id: 'membrane', ar: 'الغشاء الخلوي', en: 'cell membrane' },
    ...(plant ? [{ id: 'cell_wall', ar: 'جدار الخلية', en: 'cell wall' }] : []),
    { id: 'nucleus', ar: 'النواة (مع النويّة)', en: 'nucleus' },
    { id: 'mitochondria', ar: 'الميتوكوندريا', en: 'mitochondria' },
    { id: 'er', ar: 'الشبكة الإندوبلازمية', en: 'endoplasmic reticulum' },
    { id: 'golgi', ar: 'جهاز جولجي', en: 'Golgi apparatus' },
    { id: 'ribosomes', ar: 'الريبوسومات', en: 'ribosomes' },
    ...(plant
      ? [
          { id: 'vacuole', ar: 'الفجوة العصارية الكبيرة', en: 'central vacuole' },
          { id: 'chloroplasts', ar: 'البلاستيدات الخضراء', en: 'chloroplasts' },
        ]
      : []),
  ];
  return eduModel({
    id: plant ? 'cell.plant' : 'cell.animal',
    ar: plant ? 'الخلية النباتية' : 'الخلية الحيوانية',
    en: plant ? 'plant cell' : 'animal cell',
    group: 'biology',
    kw: plant
      ? {
          en: ['plant cell', 'cell', 'chloroplast', 'cell wall', 'vacuole', 'organelles'],
          ar: ['خلية', 'الخلية', 'خلية نباتية', 'الخلية النباتية', 'جدار الخلية', 'بلاستيدات', 'البلاستيدات', 'فجوة', 'عضيات'],
        }
      : {
          en: ['animal cell', 'cell', 'organelles', 'mitochondria', 'nucleus'],
          ar: ['خلية', 'الخلية', 'خلية حيوانية', 'الخلية الحيوانية', 'ميتوكوندريا', 'عضيات', 'نواة'],
        },
    parts,
    clips: [{ id: 'spin_organelles', ar: 'دوران العضيات', en: 'spin_organelles' }],
    pitch: 0.3,
    shadow: false,
    radius: plant ? 2.5 : 2.2,
    ground: -2.3,
    build: (clip, t) => {
      const b = new SceneBuilder();
      if (plant) b.add('cell_wall', '#86efac', WEDGE, placeAt([0, 0, 0], 2.3));
      b.add('membrane', '#fde68a', WEDGE, placeAt([0, 0, 0], 2.0));
      ball(b, 'nucleus', '#818cf8', [-0.9, 0.45, 0.1], 0.55);
      ball(b, 'nucleus', '#4338ca', [-1.0, 0.55, 0.35], 0.2, true);
      const mitos: Vec3[] = [
        [0.9, 0.7, 0.4],
        [1.0, -0.7, -0.3],
        [-0.9, -0.9, 0.3],
        [0.2, 1.2, -0.5],
      ];
      mitos.forEach((p, i) => ellipsoid(b, 'mitochondria', '#f87171', p, [0.3, 0.14, 0.14], mul(rotZ(0.5 * i), rotX(0.4 * i))));
      ring(b, 'er', '#60a5fa', 0.42, 0.05, mul(translation(-0.2, 0.0, -0.9), rotX(1.0)));
      ring(b, 'er', '#60a5fa', 0.3, 0.05, mul(translation(0.3, -0.2, -0.2), rotZ(0.6)));
      [0, 0.1, 0.2].forEach((dy) => ellipsoid(b, 'golgi', '#fbbf24', [1.0, 0.1 + dy, -0.6], [0.3, 0.06, 0.3]));
      for (let i = 0; i < 30; i++) {
        const th = rnd(i) * TAU;
        const ph = Math.acos(2 * rnd(i + 100) - 1);
        const r = 0.9 + 0.8 * rnd(i + 200);
        const p: Vec3 = [r * Math.sin(ph) * Math.cos(th), r * Math.cos(ph), r * Math.sin(ph) * Math.sin(th)];
        ball(b, 'ribosomes', '#475569', p, 0.05, true);
      }
      if (plant) {
        ball(b, 'vacuole', '#bae6fd', [0.6, -0.3, 0.5], 0.75);
        ellipsoid(b, 'chloroplasts', '#22c55e', [-0.3, -1.0, -0.6], [0.32, 0.12, 0.18], rotY(0.6));
        ellipsoid(b, 'chloroplasts', '#16a34a', [-1.3, -0.3, -0.2], [0.32, 0.12, 0.18], rotZ(0.9));
        ellipsoid(b, 'chloroplasts', '#22c55e', [0.9, -0.9, -0.9], [0.32, 0.12, 0.18], rotY(1.6));
      }
      if (clip === 'spin_organelles') {
        const s: Mat4 = rotY(TAU * t);
        for (const o of b.objects) if (o.part !== 'membrane' && o.part !== 'cell_wall') o.m = mul(s, o.m);
      }
      return b;
    },
  });
}

export const ANIMAL_CELL: EduModel = cellModel('animal');
export const PLANT_CELL: EduModel = cellModel('plant');
export { IDENTITY };
