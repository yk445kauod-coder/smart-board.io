/**
 * Ball-and-stick molecules and the NaCl lattice. Coordinates are built from the
 * real bond lengths (Angstrom) and bond angles below, scaled by K for display.
 * Colours are the standard CPK colours. validateMolecule checks every atom's
 * bond orders against its valence, so a wrong bond count cannot pass.
 */
import { SceneBuilder, Vec3, add3, cross3, norm3, scale3, sub3 } from '../geom';
import { EduModel, ball, eduModel, stick } from './kit';

const K = 1.6;
const deg = (d: number): number => (d * Math.PI) / 180;

export const VALENCE: Record<string, number> = { H: 1, C: 4, N: 3, O: 2, Cl: 1, Na: 1 };
const CPK: Record<string, string> = { H: '#f5f5f5', C: '#404040', N: '#3050f8', O: '#ff0d0d', Cl: '#1ff01f', Na: '#ab5cf2' };
const RADIUS: Record<string, number> = { H: 0.3, C: 0.42, N: 0.4, O: 0.42, Cl: 0.5, Na: 0.5 };
const NAME: Record<string, { ar: string; en: string }> = {
  H: { ar: 'ذرة الهيدروجين', en: 'hydrogen' },
  C: { ar: 'ذرة الكربون', en: 'carbon' },
  N: { ar: 'ذرة النيتروجين', en: 'nitrogen' },
  O: { ar: 'ذرة الأكسجين', en: 'oxygen' },
  Cl: { ar: 'ذرة الكلور', en: 'chlorine' },
  Na: { ar: 'أيون الصوديوم', en: 'sodium' },
};

export interface MolAtom {
  el: string;
  pos: Vec3;
}
export interface MolBond {
  a: number;
  b: number;
  order: 1 | 2 | 3;
}
export interface MolSpec {
  id: string;
  ar: string;
  en: string;
  formula: string;
  atoms: MolAtom[];
  bonds: MolBond[];
  kw: { en: string[]; ar: string[] };
}

/** Returns one message per atom whose bond orders do not add up to its valence. */
export function validateMolecule(m: MolSpec): string[] {
  const errs: string[] = [];
  m.atoms.forEach((a, i) => {
    const sum = m.bonds.filter((bd) => bd.a === i || bd.b === i).reduce((s, bd) => s + bd.order, 0);
    if (sum !== VALENCE[a.el]) errs.push(`${m.formula} atom ${i} (${a.el}) has ${sum} bond orders, needs ${VALENCE[a.el]}`);
  });
  return errs;
}

/** Two bonded atoms at distance r and bond angle theta (degrees), in the x-y plane, centre at the origin. */
function bent(r: number, theta: number): [Vec3, Vec3] {
  const h = deg(theta) / 2;
  return [
    [r * Math.sin(h) * K, r * Math.cos(h) * K, 0],
    [-r * Math.sin(h) * K, r * Math.cos(h) * K, 0],
  ];
}

/** Three bonds from the origin at angle theta between each pair, pointing away from a lone pair on +z. */
function pyramid3(r: number, theta: number): Vec3[] {
  const c = Math.sqrt((2 * Math.cos(deg(theta)) + 1) / 3);
  const s = Math.sqrt(1 - c * c);
  return [0, 120, 240].map((p) => [r * s * Math.cos(deg(p)) * K, r * s * Math.sin(deg(p)) * K, -r * c * K] as Vec3);
}

const O_H = bent(0.9572, 104.52);
const METHANE_H: Vec3[] = [
  [1, 1, 1],
  [1, -1, -1],
  [-1, 1, -1],
  [-1, -1, 1],
].map((v) => scale3(norm3(v as Vec3), 1.09 * K));
const NH3_H = pyramid3(1.012, 106.7);
const BENZ_C: Vec3[] = [0, 1, 2, 3, 4, 5].map((k) => [1.39 * K * Math.cos(deg(60 * k)), 1.39 * K * Math.sin(deg(60 * k)), 0] as Vec3);
const BENZ_H: Vec3[] = [0, 1, 2, 3, 4, 5].map((k) => [2.48 * K * Math.cos(deg(60 * k)), 2.48 * K * Math.sin(deg(60 * k)), 0] as Vec3);

function drawBond(b: SceneBuilder, part: string, p0: Vec3, p1: Vec3, order: 1 | 2 | 3): void {
  const d = norm3(sub3(p1, p0));
  const ref: Vec3 = Math.abs(d[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1];
  const side = norm3(cross3(d, ref));
  const offsets = order === 1 ? [0] : order === 2 ? [-0.09, 0.09] : [-0.15, 0, 0.15];
  for (const o of offsets) {
    stick(b, part, '#9ca3af', add3(p0, scale3(side, o)), add3(p1, scale3(side, o)), order === 1 ? 0.08 : 0.05);
  }
}

/** Builds a ball-and-stick model: one part per atom (named by element), one 'bonds' part. */
export function moleculeModel(m: MolSpec): EduModel {
  const errs = validateMolecule(m);
  if (errs.length) throw new Error(errs.join('; '));
  const seen: Record<string, number> = {};
  const total: Record<string, number> = {};
  m.atoms.forEach((a) => (total[a.el] = (total[a.el] ?? 0) + 1));
  const partIds = m.atoms.map((a) => {
    seen[a.el] = (seen[a.el] ?? 0) + 1;
    return total[a.el] > 1 ? `${NAME[a.el].en}_${seen[a.el]}` : NAME[a.el].en;
  });
  const parts = m.atoms.map((a, i) => ({
    id: partIds[i],
    ar: total[a.el] > 1 ? `${NAME[a.el].ar} ${seen[a.el]}` : NAME[a.el].ar,
    en: partIds[i],
  }));
  parts.push({ id: 'bonds', ar: 'الروابط الكيميائية', en: 'bonds' });
  return eduModel({
    id: m.id,
    ar: m.ar,
    en: m.en,
    group: 'molecules',
    kw: m.kw,
    parts,
    pitch: 0.2,
    shadow: false,
    radius: 3.2,
    ground: -2.2,
    build: () => {
      const b = new SceneBuilder();
      m.atoms.forEach((a, i) => ball(b, partIds[i], CPK[a.el], a.pos, RADIUS[a.el]));
      for (const bd of m.bonds) drawBond(b, 'bonds', m.atoms[bd.a].pos, m.atoms[bd.b].pos, bd.order);
      return b;
    },
  });
}

const atom = (el: string, pos: Vec3): MolAtom => ({ el, pos });

export const MOLECULE_SPECS: MolSpec[] = [
  {
    id: 'molecule.water',
    ar: 'جزيء الماء',
    en: 'water molecule',
    formula: 'H2O',
    atoms: [atom('O', [0, 0, 0]), atom('H', O_H[0]), atom('H', O_H[1])],
    bonds: [
      { a: 0, b: 1, order: 1 },
      { a: 0, b: 2, order: 1 },
    ],
    kw: { en: ['water', 'H2O', 'water molecule', 'molecule'], ar: ['ماء', 'الماء', 'جزيء الماء', 'جزيء', 'H2O', 'هيدروجين وأكسجين'] },
  },
  {
    id: 'molecule.co2',
    ar: 'جزيء ثاني أكسيد الكربون',
    en: 'carbon dioxide molecule',
    formula: 'CO2',
    atoms: [atom('C', [0, 0, 0]), atom('O', [-1.16 * K, 0, 0]), atom('O', [1.16 * K, 0, 0])],
    bonds: [
      { a: 0, b: 1, order: 2 },
      { a: 0, b: 2, order: 2 },
    ],
    kw: { en: ['carbon dioxide', 'CO2', 'molecule'], ar: ['ثاني أكسيد الكربون', 'ثاني اكسيد الكربون', 'CO2', 'جزيء', 'غاز'] },
  },
  {
    id: 'molecule.methane',
    ar: 'جزيء الميثان',
    en: 'methane molecule',
    formula: 'CH4',
    atoms: [atom('C', [0, 0, 0]), ...METHANE_H.map((p) => atom('H', p))],
    bonds: [0, 1, 2, 3].map((i) => ({ a: 0, b: i + 1, order: 1 as const })),
    kw: { en: ['methane', 'CH4', 'molecule'], ar: ['ميثان', 'الميثان', 'جزيء الميثان', 'CH4', 'جزيء'] },
  },
  {
    id: 'molecule.ammonia',
    ar: 'جزيء النشادر (الأمونيا)',
    en: 'ammonia molecule',
    formula: 'NH3',
    atoms: [atom('N', [0, 0, 0]), ...NH3_H.map((p) => atom('H', p))],
    bonds: [0, 1, 2].map((i) => ({ a: 0, b: i + 1, order: 1 as const })),
    kw: { en: ['ammonia', 'NH3', 'molecule'], ar: ['نشادر', 'الأمونيا', 'أمونيا', 'جزيء النشادر', 'NH3', 'جزيء'] },
  },
  {
    id: 'molecule.oxygen',
    ar: 'جزيء الأكسجين',
    en: 'oxygen molecule',
    formula: 'O2',
    atoms: [atom('O', [-0.604 * K, 0, 0]), atom('O', [0.604 * K, 0, 0])],
    bonds: [{ a: 0, b: 1, order: 2 }],
    kw: { en: ['oxygen', 'O2', 'molecule'], ar: ['أكسجين', 'الأكسجين', 'جزيء الأكسجين', 'O2', 'جزيء'] },
  },
  {
    id: 'molecule.nitrogen',
    ar: 'جزيء النيتروجين',
    en: 'nitrogen molecule',
    formula: 'N2',
    atoms: [atom('N', [-0.549 * K, 0, 0]), atom('N', [0.549 * K, 0, 0])],
    bonds: [{ a: 0, b: 1, order: 3 }],
    kw: { en: ['nitrogen', 'N2', 'molecule'], ar: ['نيتروجين', 'النيتروجين', 'جزيء النيتروجين', 'N2', 'جزيء'] },
  },
  {
    id: 'molecule.benzene',
    ar: 'جزيء البنزين',
    en: 'benzene ring',
    formula: 'C6H6',
    atoms: [...BENZ_C.map((p) => atom('C', p)), ...BENZ_H.map((p) => atom('H', p))],
    bonds: [
      ...[0, 1, 2, 3, 4, 5].map((k) => ({ a: k, b: (k + 1) % 6, order: (k % 2 === 0 ? 2 : 1) as 1 | 2 })),
      ...[0, 1, 2, 3, 4, 5].map((k) => ({ a: k, b: k + 6, order: 1 as const })),
    ],
    kw: { en: ['benzene', 'C6H6', 'aromatic ring', 'molecule'], ar: ['بنزين', 'البنزين', 'جزيء البنزين', 'حلقة البنزين', 'C6H6', 'جزيء'] },
  },
];

/** A 3 x 3 x 3 piece of the rock-salt lattice: Na+ and Cl- alternate on a cubic grid. */
export function naclModel(): EduModel {
  const SP = 1.3;
  const ions: { el: 'Na' | 'Cl'; pos: Vec3 }[] = [];
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) {
      for (let k = 0; k < 3; k++) {
        ions.push({ el: (i + j + k) % 2 === 0 ? 'Na' : 'Cl', pos: [(i - 1) * SP, (j - 1) * SP, (k - 1) * SP] });
      }
    }
  }
  const links: [number, number][] = [];
  for (let a = 0; a < ions.length; a++) {
    for (let b = a + 1; b < ions.length; b++) {
      if (Math.hypot(...sub3(ions[a].pos, ions[b].pos)) <= SP * 1.01) links.push([a, b]);
    }
  }
  return eduModel({
    id: 'crystal.nacl',
    ar: 'بلورة ملح الطعام (كلوريد الصوديوم)',
    en: 'NaCl salt crystal lattice',
    group: 'molecules',
    kw: {
      en: ['NaCl', 'salt', 'crystal', 'lattice', 'sodium chloride', 'ionic'],
      ar: ['ملح', 'ملح الطعام', 'كلوريد الصوديوم', 'بلورة', 'شبكة بلورية', 'NaCl'],
    },
    parts: [
      { id: 'sodium_ions', ar: 'أيونات الصوديوم (+)', en: 'sodium ions' },
      { id: 'chloride_ions', ar: 'أيونات الكلور (-)', en: 'chloride ions' },
      { id: 'lattice_bonds', ar: 'روابط الشبكة', en: 'lattice bonds' },
    ],
    pitch: 0.3,
    shadow: false,
    radius: 2.6,
    ground: -2.2,
    build: () => {
      const b = new SceneBuilder();
      for (const io of ions) {
        if (io.el === 'Na') ball(b, 'sodium_ions', CPK.Na, io.pos, 0.38);
        else ball(b, 'chloride_ions', CPK.Cl, io.pos, 0.5);
      }
      for (const [a, c] of links) stick(b, 'lattice_bonds', '#9ca3af', ions[a].pos, ions[c].pos, 0.04);
      return b;
    },
  });
}

export const MOLECULE_MODELS: EduModel[] = [...MOLECULE_SPECS.map(moleculeModel), naclModel()];
