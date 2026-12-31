/**
 * Public API of the pseudo-3D model engine: model ids, agent-side resolution
 * (near-miss ids, Arabic and English keywords) and the short prompt line.
 */
import { MODELS, getModel, ModelDef } from './models';
import { SHAPES } from './dsl';

export { MODELS, getModel } from './models';
export type { ModelDef } from './models';
export { validatePrimitives, primitivesToScene, MAX_PRIMITIVES } from './dsl';
export type { Primitive, CleanPrimitive } from './dsl';
export { chooseTier, TIERS } from './lod';
export type { TierId, Tier } from './lod';

export const MODEL_IDS: string[] = MODELS.map((m) => m.id);

/** One short line for the agent prompt: small on purpose. */
export function modelPromptLine(): string {
  return `model3d (animated 3D model): model one of ${MODEL_IDS.join(', ')}; Arabic names work too (مكعب, جزيء الماء, ترس, بندول); or primitives [{shape: ${SHAPES.join('|')}, position, scale, color, part}] (max 40); optional labels, animation, highlight.`;
}

/** Arabic and English phrases that point at a model. Longest phrases win. */
const KEYWORDS: Record<string, string> = {
  'جزيء الماء': 'water',
  'جزيئ الماء': 'water',
  'ثاني أكسيد الكربون': 'co2',
  'ثاني اكسيد الكربون': 'co2',
  'الميثان': 'methane',
  'جزيء الميثان': 'methane',
  'الخلية': 'cell',
  'خلية': 'cell',
  'الذرة': 'atom',
  'ذرة': 'atom',
  'الحمض النووي': 'dna',
  'دي ان ايه': 'dna',
  'النظام الشمسي': 'solar',
  'الشمس': 'solar',
  'الأرض': 'earth',
  'الارض': 'earth',
  'البيت': 'house',
  'منزل': 'house',
  'البندول': 'pendulum',
  'مكعب': 'cube',
  'منشور': 'prism',
  'هرم': 'pyramid',
  'أسطوانة': 'cylinder',
  'اسطوانة': 'cylinder',
  'مخروط': 'cone',
  'كرة': 'sphere',
  'دونات': 'torus',
  'حلقة': 'torus',
  'التروس': 'gear',
  'الترس': 'gear',
  'ترس': 'gear',
  'تروس': 'gear',
  'ترسين': 'gear',
  'الماء': 'water',
  'ماء': 'water',
  'بندول': 'pendulum',
  'ميثان': 'methane',
  'حمض نووي': 'dna',
  'الكرة': 'sphere',
  'الكره': 'sphere',
  'water': 'water',
  'co2': 'co2',
  'methane': 'methane',
  'cell': 'cell',
  'atom': 'atom',
  'dna': 'dna',
  'solar system': 'solar',
  'earth': 'earth',
  'house': 'house',
  'pendulum': 'pendulum',
  'cube': 'cube',
  'prism': 'prism',
  'pyramid': 'pyramid',
  'cylinder': 'cylinder',
  'cone': 'cone',
  'sphere': 'sphere',
  'torus': 'torus',
  'gear': 'gear',
  'solar': 'solar',
  'gears': 'gear',
  'donut': 'torus',
  'carbon dioxide': 'co2',
  'water molecule': 'water',
};

const KEYWORD_LIST = Object.keys(KEYWORDS).sort((a, b) => b.length - a.length);

/** Plain English words match on word edges, so "cone" does not match inside another word. Arabic is matched after normalising. */
function mentions(text: string, key: string): boolean {
  if (/^[a-z0-9 ]+$/.test(key)) return new RegExp(`(^|[^a-z0-9])${key}s?([^a-z0-9]|$)`).test(text.toLowerCase());
  return normal(text).includes(normal(key));
}

function normal(s: string): string {
  return s
    .toLowerCase()
    .replace(/[ً-ٟ]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[\s_\-]+/g, '');
}

function editDistance(a: string, b: string): number {
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0] ?? 0;
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const up = prev[j] ?? 0;
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      prev[j] = Math.min((prev[j] ?? 0) + 1, (prev[j - 1] ?? 0) + 1, diag + cost);
      diag = up;
    }
  }
  return prev[b.length] ?? 0;
}

/**
 * Resolves what the agent asked for. Tolerates case, spacing and one or two
 * typos; falls back to keywords in the free-text description.
 */
export function resolveModel(raw: string | undefined, description?: string): ModelDef | undefined {
  if (raw) {
    const n = normal(raw);
    const exact = MODELS.find((m) => normal(m.id) === n || normal(m.en) === n || normal(m.ar) === n);
    if (exact) return exact;
    let best: ModelDef | undefined;
    let bestD = 3;
    for (const m of MODELS) {
      for (const cand of [m.id, m.en, m.ar]) {
        const d = editDistance(n, normal(cand));
        if (d < bestD) {
          bestD = d;
          best = m;
        }
      }
    }
    if (best) return best;
  }
  const text = [raw, description].filter(Boolean).join(' ');
  if (text) {
    const lower = text.toLowerCase();
    for (const k of KEYWORD_LIST) {
      if (mentions(lower, k)) return getModel(KEYWORDS[k] ?? '');
    }
  }
  return undefined;
}
