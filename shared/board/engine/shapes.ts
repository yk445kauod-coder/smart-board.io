import { SHAPE_IDS, type ShapeId } from '../model';
import type { Box, Pt } from '../geometry';

export { SHAPE_IDS, type ShapeId };

/** Arabic display names for the shape library sheet. */
export const SHAPE_LABELS: Record<ShapeId, string> = {
  rect: 'مستطيل',
  'round-rect': 'مستطيل بزوايا دائرية',
  pill: 'كبسولة',
  ellipse: 'دائرة',
  triangle: 'مثلث',
  'right-triangle': 'مثلث قائم',
  diamond: 'معين',
  parallelogram: 'متوازي أضلاع',
  trapezoid: 'شبه منحرف',
  pentagon: 'خماسي',
  hexagon: 'سداسي',
  octagon: 'ثماني',
  star4: 'نجمة أربعة',
  star5: 'نجمة خماسية',
  star6: 'نجمة سداسية',
  heart: 'قلب',
  plus: 'علامة زائد',
  cross: 'علامة إكس',
  'arrow-right': 'سهم لليمين',
  'arrow-left': 'سهم لليسار',
  'arrow-up': 'سهم لأعلى',
  'arrow-down': 'سهم لأسفل',
  'double-arrow': 'سهم مزدوج',
  chevron: 'شيفرون',
  'home-plate': 'خطوة',
  cylinder: 'أسطوانة',
  callout: 'فقاعة كلام',
  cloud: 'سحابة',
  document: 'مستند',
  semicircle: 'نصف دائرة',
};

type U = [number, number];

/** Rescales raw points so the whole outline sits exactly inside the unit square. */
function normalizeToUnit(raw: U[]): U[] {
  const xs = raw.map((p) => p[0]);
  const ys = raw.map((p) => p[1]);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  return raw.map(([x, y]) => [(x - minX) / (maxX - minX), (y - minY) / (maxY - minY)] as U);
}

function regular(n: number, startDeg: number): U[] {
  const out: U[] = [];
  for (let i = 0; i < n; i += 1) {
    const a = ((startDeg + (360 * i) / n) * Math.PI) / 180;
    out.push([0.5 + 0.5 * Math.cos(a), 0.5 + 0.5 * Math.sin(a)]);
  }
  return out;
}

function star(points: number, inner: number): U[] {
  const out: U[] = [];
  for (let i = 0; i < points * 2; i += 1) {
    const r = i % 2 === 0 ? 0.5 : 0.5 * inner;
    const a = ((-90 + (180 * i) / points) * Math.PI) / 180;
    out.push([0.5 + r * Math.cos(a), 0.5 + r * Math.sin(a)]);
  }
  return out;
}

function ellipseUnit(steps: number, a0: number, a1: number, cx: number, cy: number, rx: number, ry: number): U[] {
  const out: U[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const a = a0 + ((a1 - a0) * i) / steps;
    out.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a)]);
  }
  return out;
}

const mirrorU = (pts: U[]): U[] => pts.map(([u, v]) => [1 - u, v]);
const mirrorV = (pts: U[]): U[] => pts.map(([u, v]) => [u, 1 - v]);

const ARROW_RIGHT: U[] = [[0, 0.25], [0.6, 0.25], [0.6, 0], [1, 0.5], [0.6, 1], [0.6, 0.75], [0, 0.75]];
const ARROW_UP: U[] = [[0.25, 1], [0.25, 0.4], [0, 0.4], [0.5, 0], [1, 0.4], [0.75, 0.4], [0.75, 1]];

const UNIT: Partial<Record<ShapeId, U[]>> = {
  rect: [[0, 0], [1, 0], [1, 1], [0, 1]],
  ellipse: ellipseUnit(48, 0, 2 * Math.PI, 0.5, 0.5, 0.5, 0.5),
  triangle: [[0.5, 0], [1, 1], [0, 1]],
  'right-triangle': [[0, 0], [0, 1], [1, 1]],
  diamond: [[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]],
  parallelogram: [[0.25, 0], [1, 0], [0.75, 1], [0, 1]],
  trapezoid: [[0.2, 0], [0.8, 0], [1, 1], [0, 1]],
  pentagon: regular(5, -90),
  hexagon: regular(6, 0),
  octagon: regular(8, 22.5),
  star4: star(4, 0.4),
  star5: star(5, 0.45),
  star6: star(6, 0.6),
  heart: normalizeToUnit(
    Array.from({ length: 64 }, (_, i) => {
      const t = (2 * Math.PI * i) / 64;
      const x = 16 * Math.sin(t) ** 3;
      const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
      return [x, -y] as U;
    }),
  ),
  plus: [[0.35, 0], [0.65, 0], [0.65, 0.35], [1, 0.35], [1, 0.65], [0.65, 0.65], [0.65, 1], [0.35, 1], [0.35, 0.65], [0, 0.65], [0, 0.35], [0.35, 0.35]],
  cross: [[0, 0.14], [0.14, 0], [0.5, 0.36], [0.86, 0], [1, 0.14], [0.64, 0.5], [1, 0.86], [0.86, 1], [0.5, 0.64], [0.14, 1], [0, 0.86], [0.36, 0.5]],
  'arrow-right': ARROW_RIGHT,
  'arrow-left': mirrorU(ARROW_RIGHT),
  'arrow-up': ARROW_UP,
  'arrow-down': mirrorV(ARROW_UP),
  'double-arrow': [[0, 0.5], [0.25, 0.1], [0.25, 0.3], [0.75, 0.3], [0.75, 0.1], [1, 0.5], [0.75, 0.9], [0.75, 0.7], [0.25, 0.7], [0.25, 0.9]],
  chevron: [[0, 0], [0.7, 0], [1, 0.5], [0.7, 1], [0, 1], [0.3, 0.5]],
  'home-plate': [[0, 0], [0.75, 0], [1, 0.5], [0.75, 1], [0, 1]],
  cylinder: [...ellipseUnit(32, 0, 2 * Math.PI, 0.5, 0.12, 0.5, 0.12), ...ellipseUnit(16, 0, Math.PI, 0.5, 0.88, 0.5, 0.12)],
  callout: [[0, 0], [1, 0], [1, 0.8], [0.35, 0.8], [0.15, 1], [0.2, 0.8], [0, 0.8]],
  cloud: Array.from({ length: 48 }, (_, i) => {
    const t = (2 * Math.PI * i) / 48;
    const r = (1 + 0.06 * Math.cos(7 * t)) / 1.06;
    return [0.5 + 0.5 * r * Math.cos(t), 0.5 + 0.5 * r * Math.sin(t)] as U;
  }),
  document: [[0, 0], [1, 0], [1, 0.85], [0.75, 0.95], [0.5, 0.85], [0.25, 0.95], [0, 0.85]],
  semicircle: ellipseUnit(24, Math.PI, 2 * Math.PI, 0.5, 1, 0.5, 1),
};

/** Rounded rectangle in absolute coordinates. `r` is clamped to half the smaller side. */
function roundRect(b: Box, r: number): Pt[] {
  const k = Math.max(0, Math.min(r, b.w / 2, b.h / 2));
  const corners: Array<[number, number, number]> = [
    [b.x + b.w - k, b.y + k, -90],
    [b.x + b.w - k, b.y + b.h - k, 0],
    [b.x + k, b.y + b.h - k, 90],
    [b.x + k, b.y + k, 180],
  ];
  const out: Pt[] = [];
  for (const [cx, cy, deg] of corners) {
    for (let i = 0; i <= 6; i += 1) {
      const a = ((deg + (90 * i) / 6) * Math.PI) / 180;
      out.push({ x: cx + k * Math.cos(a), y: cy + k * Math.sin(a) });
    }
  }
  return out;
}

/** Closed outline of a library shape, placed in the box. Every id has an outline. */
export function shapeOutline(id: ShapeId, b: Box): Pt[] {
  if (id === 'round-rect') return roundRect(b, Math.min(b.w, b.h) * 0.2);
  if (id === 'pill') return roundRect(b, Math.min(b.w, b.h) / 2);
  const unit = UNIT[id] ?? UNIT.rect ?? [];
  return unit.map(([u, v]) => ({ x: b.x + u * b.w, y: b.y + v * b.h }));
}
