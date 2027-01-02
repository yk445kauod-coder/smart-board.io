/**
 * Public API of the pseudo-3D model engine: model ids, agent-side resolution
 * (near-miss ids, Arabic and English keywords) and the short prompt line.
 */
import { MODELS, getModel, ModelDef } from './models';
import { SHAPES } from './dsl';
import { EDU_MODELS } from './edu/index';

export { MODELS, getModel } from './models';
export type { ModelDef } from './models';
export { validatePrimitives, primitivesToScene, MAX_PRIMITIVES } from './dsl';
export type { Primitive, CleanPrimitive } from './dsl';
export { chooseTier, TIERS } from './lod';
export type { TierId, Tier } from './lod';

export const MODEL_IDS: string[] = MODELS.map((m) => m.id);

/** One short line for the agent prompt: small on purpose. */
const EDU_IDS = new Set(EDU_MODELS.map((m) => m.id));

/** Education ids the agent should see in its prompt. Everything else is found with models.search. */
const COMMON_EDU_IDS = ['molecule.water', 'cell.animal', 'heart', 'solar.system'];

/** One line for the agent prompt (kept under 600 characters, the prompt budget splits longer lines). */
export function modelPromptLine(): string {
  const other = MODEL_IDS.filter((id) => !EDU_IDS.has(id) && !(id in ALIAS));
  const common = COMMON_EDU_IDS.filter((id) => EDU_IDS.has(id));
  return `model3d (animated 3D model). Education models come first in models.search (Arabic and English work). Ids: ${common.join(", ")}. Other ids: ${other.join(", ")}. Any other topic: models.search, then import.`;
}

/** Arabic and English phrases that point at a model. Longest phrases win. */
const KEYWORDS: Record<string, string> = {
  'جزيء الماء': 'molecule.water',
  'جزيئ الماء': 'molecule.water',
  'ثاني أكسيد الكربون': 'molecule.co2',
  'ثاني اكسيد الكربون': 'molecule.co2',
  'الميثان': 'molecule.methane',
  'جزيء الميثان': 'molecule.methane',
  'الخلية': 'cell.animal',
  'خلية': 'cell.animal',
  'الذرة': 'atom.H',
  'ذرة': 'atom.H',
  'الحمض النووي': 'dna.helix',
  'دي ان ايه': 'dna.helix',
  'النظام الشمسي': 'solar.system',
  'الشمس': 'solar.system',
  'الأرض': 'earth.tilt',
  'الارض': 'earth.tilt',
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
  'الماء': 'molecule.water',
  'ماء': 'molecule.water',
  'بندول': 'pendulum',
  'ميثان': 'molecule.methane',
  'حمض نووي': 'dna.helix',
  'الكرة': 'sphere',
  'الكره': 'sphere',
  'water': 'molecule.water',
  'co2': 'molecule.co2',
  'methane': 'molecule.methane',
  'cell': 'cell.animal',
  'atom': 'atom.H',
  'dna': 'dna.helix',
  'solar system': 'solar.system',
  'earth': 'earth.tilt',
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
  'solar': 'solar.system',
  'gears': 'gear',
  'donut': 'torus',
  'carbon dioxide': 'molecule.co2',
  'water molecule': 'molecule.water',
  'كوكب': 'solar.system',
  'الكواكب': 'solar.system',
  'خلية نباتية': 'cell.plant',
  'الخلية النباتية': 'cell.plant',
};

for (const m of EDU_MODELS) {
  for (const k of [...m.kw.ar, ...m.kw.en]) {
    const key = k.toLowerCase();
    if (key.length >= 3 && !(key in KEYWORDS)) KEYWORDS[key] = m.id;
  }
}
const KEYWORD_LIST = Object.keys(KEYWORDS).sort((a, b) => b.length - a.length);

/** Short names the agent often uses, mapped to the education model it should pick. */
const ALIAS: Record<string, string> = {
  water: 'molecule.water',
  co2: 'molecule.co2',
  methane: 'molecule.methane',
  ammonia: 'molecule.ammonia',
  benzene: 'molecule.benzene',
  cell: 'cell.animal',
  atom: 'atom.H',
  dna: 'dna.helix',
  solar: 'solar.system',
  earth: 'earth.tilt',
};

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

export function editDistance(a: string, b: string): number {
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
/** A legacy id that has an education model (water, cell, ...) resolves to that model. */
function viaAlias(m: ModelDef): ModelDef {
  const target = ALIAS[m.id];
  return (target && getModel(target)) || m;
}

export function resolveModel(raw: string | undefined, description?: string): ModelDef | undefined {
  if (raw) {
    const n = normal(raw);
    const alias = ALIAS[n];
    if (alias && getModel(alias)) return getModel(alias);
    const exact = MODELS.find((m) => normal(m.id) === n || normal(m.en) === n || normal(m.ar) === n);
    if (exact) return viaAlias(exact);
    let best: ModelDef | undefined;
    let bestD = 3;
    // Short names first, so "wter" means the water molecule, not the legacy 'water' model (ties go to the alias).
    for (const [key, target] of Object.entries(ALIAS)) {
      const d = editDistance(n, key);
      const m = getModel(target);
      if (m && d < bestD) {
        bestD = d;
        best = m;
      }
    }
    for (const m of MODELS) {
      for (const cand of [m.id, m.en, m.ar]) {
        const d = editDistance(n, normal(cand));
        if (d < bestD) {
          bestD = d;
          best = m;
        }
      }
    }
    if (best) return viaAlias(best);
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
