/**
 * r3Dfr (Realtime 3D Frame-by-Frame Rendering) public API: turns a board element into the spec for its 3D slab, and reads the agent's options (material,
 * depth, spin) tolerant of near misses. Pure: no DOM, so it is unit-tested in Node.
 */
import { editDistance } from '../model3d';
import { DEFAULT_MATERIAL, MATERIAL_IDS, MaterialId } from './materials';
import { Pt, cleanOutline, convexHull, ellipseOutline, rectOutline } from './mesh';
import type { R3dfrSpec } from './frames';

export { DEFAULT_MATERIAL, MATERIAL_IDS } from './materials';
export type { MaterialId } from './materials';
export { r3dfrKey } from './cache';
export { R3DFR_FRAMES, buildR3dfrScene, renderR3dfrFrames } from './frames';
export type { R3dfrSpec } from './frames';

export const DEFAULT_COLOR = '#0F766E';
const DEFAULT_DEPTH_PCT = 12;
const MIN_DEPTH_PCT = 2;
const MAX_DEPTH_PCT = 60;

/** Thickness from the agent: a percentage of the element's longest side, 2 to 60. */
export function normaliseDepth(raw: unknown): number {
  const v = typeof raw === 'number' ? raw : typeof raw === 'string' ? parseFloat(raw) : NaN;
  const pct = Number.isFinite(v) ? Math.min(MAX_DEPTH_PCT, Math.max(MIN_DEPTH_PCT, v)) : DEFAULT_DEPTH_PCT;
  return pct / 100;
}

const MATERIAL_WORDS: Record<MaterialId, string[]> = {
  plastic: ['plastic', 'plastik', 'بلاستيك', 'بلاستيكي', 'بلاستك'],
  metal: ['metal', 'metallic', 'steel', 'معدن', 'معدني', 'حديد', 'ستيل'],
  glass: ['glass', 'زجاج', 'زجاجي'],
  paper: ['paper', 'ورق', 'ورقي', 'كرتون'],
  gold: ['gold', 'golden', 'ذهب', 'ذهبي', 'دهب'],
  wood: ['wood', 'wooden', 'خشب', 'خشبي'],
  rubber: ['rubber', 'rubbery', 'مطاط', 'مطاطي', 'كاوتشوك'],
  chrome: ['chrome', 'chromed', 'crom', 'كروم', 'كرومي'],
  marble: ['marble', 'marbled', 'رخام', 'رخامي'],
  neon: ['neon', 'نيون', 'نيوني'],
};

const squash = (s: string): string => s.toLowerCase().replace(/[\s_-]+/g, '');

/** Material from the agent, with one or two typos forgiven. Anything unknown becomes plastic. */
export function normaliseMaterial(raw: unknown): MaterialId {
  if (typeof raw !== 'string') return DEFAULT_MATERIAL;
  const n = squash(raw);
  if (!n) return DEFAULT_MATERIAL;
  for (const id of MATERIAL_IDS) {
    if (MATERIAL_WORDS[id].some((w) => squash(w) === n)) return id;
  }
  let best: MaterialId | undefined;
  let bestD = 3;
  for (const id of MATERIAL_IDS) {
    for (const w of [id, ...MATERIAL_WORDS[id]]) {
      const d = editDistance(n, squash(w));
      if (d < bestD) {
        bestD = d;
        best = id;
      }
    }
  }
  return best ?? DEFAULT_MATERIAL;
}

const SPIN_YES = ['true', 'yes', 'on', '1', 'نعم', 'تلقائي', 'دوران'];

/** Spin on or off. Anything that is not a clear yes means off: the object turns only when the reader moves it. */
export function normaliseSpin(raw: unknown): boolean {
  if (typeof raw === 'boolean') return raw;
  if (typeof raw === 'string') return SPIN_YES.includes(raw.trim().toLowerCase());
  return false;
}

export function normaliseColor(raw: unknown): string {
  return typeof raw === 'string' && /^#[0-9a-f]{6}$/i.test(raw.trim()) ? raw.trim().toLowerCase() : DEFAULT_COLOR;
}

/** Points from [x, y] pairs or {x, y} objects. Anything else is dropped. */
export function toPoints(raw: unknown): Pt[] {
  if (!Array.isArray(raw)) return [];
  const out: Pt[] = [];
  for (const p of raw) {
    if (Array.isArray(p) && typeof p[0] === 'number' && typeof p[1] === 'number') out.push([p[0], p[1]]);
    else if (p && typeof p === 'object' && typeof (p as { x?: unknown }).x === 'number' && typeof (p as { y?: unknown }).y === 'number') {
      out.push([(p as { x: number }).x, (p as { y: number }).y]);
    }
  }
  return out;
}

const clampSize = (v: number): number => (Number.isFinite(v) ? Math.min(4000, Math.max(20, v)) : 200);

export interface OutlineInput {
  type?: string;
  width: number;
  height: number;
  /** Drawn stroke or SVG path points. */
  points?: unknown;
  /** True for a circle or ellipse shape. */
  circle?: boolean;
}

/**
 * Closed outline for an element. A drawn stroke becomes its convex hull; a circle or ellipse is an ellipse;
 * everything else (text boxes, images, rectangles, stickies) is a rounded rectangle of its bounds.
 */
export function outlineForElement(input: OutlineInput): Pt[] {
  const w = clampSize(input.width);
  const h = clampSize(input.height);
  const pts = cleanOutline(toPoints(input.points));
  if (pts.length >= 3) {
    const hull = convexHull(pts);
    if (hull.length >= 3) return hull;
  }
  if (input.circle || input.type === 'ellipse') return ellipseOutline(w, h);
  return rectOutline(w, h, Math.min(w, h) * 0.08);
}

export interface SpecInput extends OutlineInput {
  color?: unknown;
  material?: unknown;
  depth?: unknown;
  text?: unknown;
}

const MAX_TEXT = 200;

/** Text for glyph extrusion: one line, trimmed, at most 200 characters. Empty means no text. */
export function normaliseText(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/\s+/g, ' ').trim().slice(0, MAX_TEXT);
}

/** The spec the 3D slab is rendered from. Points are rounded so equal elements share one cache key. */
export function specForElement(input: SpecInput): R3dfrSpec {
  const points = outlineForElement(input).map(([x, y]): Pt => [Math.round(x * 100) / 100, Math.round(y * 100) / 100]);
  const text = normaliseText(input.text);
  return {
    points,
    depth: Math.max(0.02, Math.min(0.6, normaliseDepth(input.depth) * 1)),
    material: normaliseMaterial(input.material),
    color: normaliseColor(input.color),
    ...(text ? { text } : {}),
  };
}

/** One short line for the agent prompt. */
export function r3dfrPromptLine(): string {
  return `r3dfr (3D look for an element): {type:"r3dfr", target: element id, material: ${MATERIAL_IDS.join('|')}, depth: 2-60, spin: true|false}.`;
}
