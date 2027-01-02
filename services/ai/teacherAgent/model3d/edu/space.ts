/**
 * Space models: the solar system (sun and eight planets, Saturn's rings, orbit
 * rings), Earth with its axial tilt, and the moon-phase trio.
 *
 * Scale: distances and sizes are NOT to scale. Orbit radii use
 * r = 0.9 + 0.65 * sqrt(AU) so the inner planets stay readable; planet sizes
 * are chosen for visibility. The labels say so in the model description.
 */
import { IDENTITY, Mat4, SceneBuilder, Vec3, mul, placeAt, rotX, rotY, rotZ, scaling, sphereMesh, translation, cylinderMesh } from '../geom';
import type { PartInfo } from '../models';
import { EduModel, TAU, ball, eduModel, ring } from './kit';

export interface Planet {
  id: string;
  ar: string;
  en: string;
  au: number;
  size: number;
  color: string;
  /** Orbital speed factor for the animation only (not to scale). */
  speed: number;
}

export const PLANETS: Planet[] = [
  { id: 'mercury', ar: 'عطارد', en: 'Mercury', au: 0.39, size: 0.08, color: '#a8a29e', speed: 4.15 },
  { id: 'venus', ar: 'الزهرة', en: 'Venus', au: 0.72, size: 0.13, color: '#fcd34d', speed: 1.62 },
  { id: 'earth', ar: 'الأرض', en: 'Earth', au: 1.0, size: 0.14, color: '#2563eb', speed: 1.0 },
  { id: 'mars', ar: 'المريخ', en: 'Mars', au: 1.52, size: 0.1, color: '#dc2626', speed: 0.53 },
  { id: 'jupiter', ar: 'المشتري', en: 'Jupiter', au: 5.2, size: 0.32, color: '#d6a56a', speed: 0.084 },
  { id: 'saturn', ar: 'زحل', en: 'Saturn', au: 9.54, size: 0.28, color: '#eab676', speed: 0.034 },
  { id: 'uranus', ar: 'أورانوس', en: 'Uranus', au: 19.2, size: 0.2, color: '#67e8f9', speed: 0.012 },
  { id: 'neptune', ar: 'نبتون', en: 'Neptune', au: 30.1, size: 0.19, color: '#1d4ed8', speed: 0.006 },
];

/** Compressed display radius for an orbit at `au` astronomical units. */
export function orbitRadius(au: number): number {
  return 0.9 + 0.65 * Math.sqrt(au);
}

const SUN_R = 0.6;
const SPHERE = sphereMesh(24, 16);
const TILT = (23.4 * Math.PI) / 180;

/** Planet start angles, spread around the circle so the picture is not a straight line. */
const START = [0.3, 1.9, 3.1, 4.4, 0.9, 2.6, 5.0, 3.8];

export const SOLAR_SYSTEM: EduModel = eduModel({
  id: 'solar.system',
  ar: 'المجموعة الشمسية',
  en: 'solar system',
  group: 'space',
  kw: {
    en: ['solar system', 'sun', 'planets', 'Mercury', 'Venus', 'Earth', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune', 'orbit'],
    ar: ['المجموعة الشمسية', 'النظام الشمسي', 'الشمس', 'كواكب', 'الكواكب', 'عطارد', 'الزهرة', 'الأرض', 'المريخ', 'المشتري', 'زحل', 'أورانوس', 'نبتون', 'مدار'],
  },
  parts: [
    { id: 'sun', ar: 'الشمس', en: 'sun' },
    ...PLANETS.map((p) => ({ id: p.id, ar: p.ar, en: p.en })),
    { id: 'saturn_rings', ar: 'حلقات زحل', en: "Saturn's rings" },
    { id: 'orbit_rings', ar: 'مدارات الكواكب', en: 'orbit rings' },
  ],
  clips: [{ id: 'orbit', ar: 'حركة الكواكب حول الشمس', en: 'orbit' }],
  pitch: 0.75,
  shadow: false,
  radius: 5.2,
  ground: -1.0,
  build: (clip, t) => {
    const b = new SceneBuilder();
    b.add('sun', '#fbbf24', SPHERE, placeAt([0, 0, 0], SUN_R), true);
    PLANETS.forEach((p, i) => {
      const R = orbitRadius(p.au);
      ring(b, 'orbit_rings', '#475569', R, 0.008, IDENTITY);
      const a = START[i] + (clip === 'orbit' ? TAU * t * p.speed * 0.25 : 0);
      const pos: Vec3 = [R * Math.cos(a), 0, R * Math.sin(a)];
      b.add(p.id, p.color, SPHERE, mul(translation(...pos), placeAt([0, 0, 0], p.size)));
      if (p.id === 'saturn') {
        // Rings lie in the planet's equator, tilted with the planet.
        ring(b, 'saturn_rings', '#d6c7a1', p.size * 1.7, 0.03, mul(translation(...pos), rotX(0.47)));
        ring(b, 'saturn_rings', '#b8a67a', p.size * 2.2, 0.02, mul(translation(...pos), rotX(0.47)));
      }
    });
    return b;
  },
});

/** Earth with its axis tilted by 23.4 degrees, and a spinning turn for the clip. */
export const EARTH_TILT: EduModel = eduModel({
  id: 'earth.tilt',
  ar: 'الأرض ومحور الميل',
  en: 'Earth with axial tilt',
  group: 'space',
  kw: {
    en: ['Earth', 'axial tilt', 'axis', 'seasons', 'rotation', 'planet'],
    ar: ['الأرض', 'ميل المحور', 'محور الأرض', 'الفصول', 'دوران الأرض', 'كوكب الأرض'],
  },
  parts: [
    { id: 'earth', ar: 'الأرض', en: 'Earth' },
    { id: 'axis', ar: 'محور الأرض (ميله 23.4 درجة)', en: 'axis (tilt 23.4 degrees)' },
    { id: 'equator', ar: 'خط الاستواء', en: 'equator' },
  ],
  clips: [{ id: 'spin', ar: 'دوران الأرض', en: 'spin' }],
  pitch: 0.25,
  shadow: false,
  radius: 2.2,
  ground: -1.5,
  build: (clip, t) => {
    const b = new SceneBuilder();
    const tilt = mul(rotZ(TILT), clip === 'spin' ? rotY(TAU * t) : IDENTITY);
    b.add('earth', '#2563eb', SPHERE, mul(tilt, placeAt([0, 0, 0], 1.0)));
    b.add('axis', '#e2e8f0', cylinderMesh(12), mul(tilt, mul(scaling(0.02, 1.5, 0.02), IDENTITY)));
    ring(b, 'equator', '#facc15', 1.02, 0.015, mul(tilt, IDENTITY));
    return b;
  },
});

/** Three moons: new (dark), half (lit right side) and full, with the lit side facing the sun direction. */
export const MOON_PHASES: EduModel = eduModel({
  id: 'moon.phases',
  ar: 'أطوار القمر',
  en: 'moon phases',
  group: 'space',
  kw: {
    en: ['moon', 'moon phases', 'new moon', 'full moon', 'half moon', 'lunar phases'],
    ar: ['القمر', 'أطوار القمر', 'طور القمر', 'هلال', 'بدر', 'القمر الجديد', 'القمر المكتمل', 'تربيع'],
  },
  parts: [
    { id: 'moon_dark_side', ar: 'الجانب المظلم من القمر', en: 'dark side of the moon' },
    { id: 'moon_lit_side', ar: 'الجانب المضيء من القمر', en: 'lit side of the moon' },
  ],
  pitch: 0.1,
  shadow: false,
  radius: 2.6,
  ground: -1.0,
  build: () => {
    const b = new SceneBuilder();
    const HALF = sphereMesh(24, 16, 0, Math.PI);
    [-2.2, 0, 2.2].forEach((x, i) => {
      const m = translation(x, 0, 0);
      // Dark ball for every moon; the lit part is a half-sphere (new=none, half=one side, full=whole).
      b.add('moon_dark_side', '#475569', SPHERE, mul(m, placeAt([0, 0, 0], 0.9)));
      if (i === 1) b.add('moon_lit_side', '#e5e7eb', HALF, mul(m, mul(rotY(Math.PI / 2), placeAt([0, 0, 0], 0.91))));
      if (i === 2) b.add('moon_lit_side', '#e5e7eb', SPHERE, mul(m, placeAt([0, 0, 0], 0.91)));
    });
    return b;
  },
});

export const SPACE_MODELS: EduModel[] = [SOLAR_SYSTEM, EARTH_TILT, MOON_PHASES];
