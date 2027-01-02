/**
 * Keyword search over the ready-made model library (manifest.json, built by
 * scripts/model3d/library/build-library.mjs). Arabic and English. Arabic matching
 * folds spelling variants (alef forms, taa marbuta, alef maksura, diacritics) and
 * also accepts one-letter near misses on longer words.
 */
import { EDU_MODELS } from '../edu/index';
import type { EduModel } from '../edu/kit';

export interface LibraryModel {
  id: string;
  name: { en: string; ar: string };
  keywords: { en: string[]; ar: string[] };
  tags: string[];
  category: string;
  file: string;
  bytes: number;
  triangles: number;
  bbox: { min: number[]; max: number[]; size: number[] } | null;
  licence: { spdx: string; url: string; author: string; attribution: string; collection: string; sourceUrl: string };
}

/** The Kenney and Khronos models were removed (not educational). Only education models are searched. */
export const LIBRARY: LibraryModel[] = [];

/** Folds Arabic spelling variants so that common misspellings still match. */
export function foldArabic(s: string): string {
  return s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[ً-ْٰـ]/g, '')
    .replace(/[إأآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .trim();
}

function tokens(s: string): string[] {
  return foldArabic(s)
    .split(/[\s,;/|\-_()]+/)
    .filter((t) => t.length > 0);
}

/** Levenshtein distance, capped: returns limit+1 as soon as the distance is known to exceed limit. */
export function editDistance(a: string, b: string, limit = 1): number {
  if (Math.abs(a.length - b.length) > limit) return limit + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let best = cur[0];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      best = Math.min(best, cur[j]);
    }
    if (best > limit) return limit + 1;
    prev = cur;
  }
  return prev[b.length];
}

function tokenScore(q: string, word: string): number {
  if (q === word) return 3;
  if (q.length >= 4 && word.length >= 4 && editDistance(q, word, 1) <= 1) return 2;
  return 0;
}

export interface SearchHit {
  model: LibraryModel;
  score: number;
}

/** Ranked search. Returns at most `limit` hits with score above zero. */
export function searchLibrary(query: string, limit = 5): SearchHit[] {
  const qs = tokens(query.slice(0, 80));
  if (qs.length === 0) return [];
  const hits: SearchHit[] = [];
  for (const model of LIBRARY) {
    const kws = [...model.keywords.en, ...model.keywords.ar].flatMap(tokens);
    const names = tokens(`${model.name.en} ${model.name.ar}`);
    const tags = model.tags.flatMap(tokens);
    let score = 0;
    for (const q of qs) {
      let best = 0;
      for (const w of kws) best = Math.max(best, tokenScore(q, w));
      for (const w of names) best = Math.max(best, tokenScore(q, w) - 0.5);
      for (const w of tags) best = Math.max(best, tokenScore(q, w) - 0.5);
      score += Math.max(0, best);
    }
    if (score > 0) hits.push({ model, score });
  }
  hits.sort((a, b) => b.score - a.score || a.model.id.localeCompare(b.model.id));
  return hits.slice(0, Math.max(1, Math.min(limit, 10)));
}

export interface ModelHit {
  model: LibraryModel;
  score: number;
  kind: 'education' | 'library';
}

function eduAsLibrary(m: EduModel): LibraryModel {
  return {
    id: m.id,
    name: { en: m.en, ar: m.ar },
    keywords: { en: m.kw.en, ar: m.kw.ar },
    tags: [m.group],
    category: 'education',
    file: '',
    bytes: 0,
    triangles: 0,
    bbox: null,
    licence: { spdx: 'LicenseRef-project', url: '', author: 'Smart Board project', attribution: 'Procedural model written for the project', collection: 'education kit', sourceUrl: '' },
  };
}

/** A whole-phrase hit (a full keyword or name) outranks any mix of single-word hits. */
const WHOLE_BONUS = 10;
/** The default pick for a broad word: "atom" opens with hydrogen, "planet" with the solar system. */
const GENERIC_BONUS = 20;
const GENERIC_DEFAULT = new Map<string, string>(
  Object.entries({
    atom: 'atom.H', ذرة: 'atom.H', الذرة: 'atom.H',
    planet: 'solar.system', planets: 'solar.system', كوكب: 'solar.system', الكوكب: 'solar.system', كواكب: 'solar.system', الكواكب: 'solar.system',
  }).map(([k, v]): [string, string] => [foldArabic(k), v]),
);

/** Folded whole keywords and names of an education model, for exact-phrase matching. */
function wholeNames(m: EduModel): Set<string> {
  return new Set([...m.kw.en, ...m.kw.ar, m.en, m.ar].map((s) => foldArabic(s).replace(/\s+/g, ' ').trim()));
}

/**
 * Education models first (they are drawn from code, so always available), then the
 * library. Library entries in category misc are left out unless includeMisc is true.
 */
export function searchModels(query: string, limit = 5, includeMisc = false): ModelHit[] {
  const qs = tokens(query.slice(0, 80));
  if (qs.length === 0) return [];
  const scoreOf = (kws: string[], names: string[], tags: string[]): number => {
    let total = 0;
    for (const q of qs) {
      let best = 0;
      for (const w of kws) best = Math.max(best, tokenScore(q, w));
      for (const w of names) best = Math.max(best, tokenScore(q, w) - 0.5);
      for (const w of tags) best = Math.max(best, tokenScore(q, w) - 0.5);
      total += Math.max(0, best);
    }
    return total;
  };
  const byScore = (a: ModelHit, b: ModelHit): number => b.score - a.score || a.model.id.localeCompare(b.model.id);
  const phrase = foldArabic(query.slice(0, 80)).replace(/\s+/g, ' ').trim();
  const edu: ModelHit[] = [];
  for (const m of EDU_MODELS) {
    const tokenTotal = scoreOf([...m.kw.en, ...m.kw.ar].flatMap(tokens), tokens(`${m.en} ${m.ar}`), tokens(m.group));
    if (tokenTotal <= 0) continue;
    const whole = wholeNames(m).has(phrase) ? WHOLE_BONUS : 0;
    const generic = GENERIC_DEFAULT.get(phrase) === m.id ? GENERIC_BONUS : 0;
    edu.push({ model: eduAsLibrary(m), score: tokenTotal + whole + generic, kind: 'education' });
  }
  const lib: ModelHit[] = [];
  for (const model of LIBRARY) {
    if (model.category === 'misc' && !includeMisc) continue;
    const score = scoreOf([...model.keywords.en, ...model.keywords.ar].flatMap(tokens), tokens(`${model.name.en} ${model.name.ar}`), model.tags.flatMap(tokens));
    if (score > 0) lib.push({ model, score, kind: 'library' });
  }
  return [...edu.sort(byScore), ...lib.sort(byScore)].slice(0, Math.max(1, Math.min(limit, 10)));
}
