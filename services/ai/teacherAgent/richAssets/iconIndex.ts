import { ICON_ROWS } from './iconData.generated';

/**
 * Keyword index over the bundled icon set. Matching is forgiving: Arabic tashkeel, alef
 * and ta marbuta forms, the definite article and English plurals are normalised; common
 * synonyms are expanded; and near misses (one or two typed letters off) still match.
 */

export type IconLang = 'ar' | 'en';
export interface IconMatch {
  name: string;
  category: string;
  score: number;
}

interface Entry {
  name: string;
  category: string;
  body: string;
  terms: Array<{ t: string; lang: 'ar' | 'en' | 'name' }>;
}

/** Words that mean the same thing across the two languages. Each group is one concept. */
const SYNONYM_GROUPS: string[][] = [
  ['ماء', 'مياه', 'water'],
  ['شمس', 'شمسي', 'sun', 'solar'],
  ['قمر', 'قمري', 'moon', 'lunar'],
  ['حاسوب', 'كمبيوتر', 'computer', 'pc', 'laptop'],
  ['هاتف', 'جوال', 'موبايل', 'phone', 'mobile', 'smartphone'],
  ['خلية', 'cell'],
  ['قلب', 'heart'],
  ['نبات', 'نبتة', 'plant'],
  ['كتاب', 'book'],
  ['صاروخ', 'rocket'],
  ['مغناطيس', 'magnet', 'magnetism'],
  ['دماغ', 'مخ', 'brain'],
  ['رياضيات', 'math', 'maths', 'mathematics'],
  ['خريطة', 'map'],
  ['تاريخ', 'history'],
  ['لغة', 'language'],
  ['علم', 'science'],
  ['طاقة', 'energy'],
  ['كهرباء', 'كهربائي', 'electricity', 'electric'],
  ['جسم', 'body'],
  ['طبيعة', 'nature'],
  ['تعليم', 'education', 'school', 'مدرسة'],
  ['بيت', 'منزل', 'house', 'home'],
  ['نجمة', 'star'],
  ['مطر', 'rain'],
  ['ذرة', 'atom'],
  ['سحابة', 'cloud'],
  ['ساعة', 'clock', 'watch'],
  ['حرارة', 'temperature', 'heat'],
  ['مجهر', 'ميكروسكوب', 'microscope'],
  ['دواء', 'pill', 'medicine'],
];

const AR_DIACRITICS = /[ؐ-ًؚ-ٰٟۖ-ۭـ]/g;

export function normalizeTerm(raw: string): string {
  return String(raw)
    .toLowerCase()
    .normalize('NFKC')
    .replace(AR_DIACRITICS, '')
    .replace(/[إأآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** One canonical token: Arabic article stripped, English plural folded to the singular. */
export function canonical(token: string): string {
  let t = token;
  if (/[؀-ۿ]/.test(t) && t.startsWith('ال') && t.length > 3) t = t.slice(2);
  if (/^[a-z]+$/.test(t) && t.length > 3 && !t.endsWith('ss')) {
    t = t.endsWith('ies') ? `${t.slice(0, -3)}y` : t.endsWith('s') ? t.slice(0, -1) : t;
  }
  return t;
}

export function tokens(text: string): string[] {
  return normalizeTerm(text).split(' ').filter(Boolean).map(canonical);
}

export function levenshtein(a: string, b: string, limit: number): number {
  if (Math.abs(a.length - b.length) > limit) return limit + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i += 1) {
    const cur = [i];
    let rowMin = cur[0];
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      rowMin = Math.min(rowMin, cur[j]);
    }
    if (rowMin > limit) return limit + 1;
    prev = cur;
  }
  return prev[b.length];
}

/** Similarity of one query token to one index term: exact, near miss, or partial. */
export function tokenSimilarity(q: string, t: string): number {
  if (q === t) return 1;
  const allowed = q.length >= 7 ? 2 : q.length >= 4 ? 1 : 0;
  if (allowed > 0 && t.length >= 4) {
    const d = levenshtein(q, t, allowed);
    if (d <= allowed) return 0.8 - 0.1 * d;
  }
  if (q.length >= 4 && t.length >= 4 && (t.includes(q) || q.includes(t))) return 0.6;
  return 0;
}

interface Index {
  entries: Entry[];
  vocab: Map<string, Array<{ i: number; lang: 'ar' | 'en' | 'name' }>>;
  synonyms: Map<string, string[]>;
}

let cached: Index | undefined;

function build(): Index {
  const entries: Entry[] = [];
  const vocab = new Map<string, Array<{ i: number; lang: 'ar' | 'en' | 'name' }>>();
  for (const [name, category, en, ar, body] of ICON_ROWS) {
    const i = entries.length;
    const terms: Entry['terms'] = [];
    for (const part of name.split('-')) terms.push({ t: canonical(normalizeTerm(part)), lang: 'name' });
    for (const term of en.split(',')) for (const t of tokens(term)) terms.push({ t, lang: 'en' });
    for (const term of ar.split(',')) for (const t of tokens(term)) terms.push({ t, lang: 'ar' });
    entries.push({ name, category, body, terms });
    for (const { t, lang } of terms) {
      const list = vocab.get(t) ?? [];
      if (!list.some((x) => x.i === i && x.lang === lang)) list.push({ i, lang });
      vocab.set(t, list);
    }
  }
  const synonyms = new Map<string, string[]>();
  for (const group of SYNONYM_GROUPS) {
    const members = group.map((w) => canonical(normalizeTerm(w))).filter(Boolean);
    for (const m of members) synonyms.set(m, [...new Set([...(synonyms.get(m) ?? []), ...members.filter((x) => x !== m)])]);
  }
  return { entries, vocab, synonyms };
}

function index(): Index {
  if (!cached) cached = build();
  return cached;
}

/** Best icons for a free-text query, highest score first. Scores run 0..1. */
export function findIcon(query: string, lang: IconLang = 'ar', limit = 5): IconMatch[] {
  const qs = tokens(query);
  if (qs.length === 0) return [];
  const { entries, vocab, synonyms } = index();
  const total = new Float64Array(entries.length);
  for (const q of qs) {
    const best = new Float64Array(entries.length);
    const weight = (lang2: 'ar' | 'en' | 'name'): number => (lang2 === 'name' ? 0.95 : lang2 === lang ? 1 : 0.9);
    const credit = (t: string, sim: number): void => {
      for (const { i, lang: l } of vocab.get(t) ?? []) {
        const v = sim * weight(l);
        if (v > best[i]) best[i] = v;
      }
    };
    for (const syn of synonyms.get(q) ?? []) credit(syn, 0.85);
    for (const [t] of vocab) {
      const sim = tokenSimilarity(q, t);
      if (sim > 0) credit(t, sim);
    }
    for (let i = 0; i < best.length; i += 1) total[i] += best[i];
  }
  const out: IconMatch[] = [];
  for (let i = 0; i < entries.length; i += 1) {
    const score = total[i] / qs.length;
    if (score >= 0.5) out.push({ name: entries[i].name, category: entries[i].category, score: Math.round(score * 100) / 100 });
  }
  out.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
  return out.slice(0, Math.max(1, limit));
}

export function iconCount(): number {
  return index().entries.length;
}

export function iconNames(): string[] {
  return index().entries.map((e) => e.name);
}

/** Full svg for one icon. Strokes use the given colour; the 24 grid is kept. */
export function iconSvg(name: string, color = 'currentColor', size = 48): string | null {
  const e = index().entries.find((x) => x.name === name);
  if (!e) return null;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${e.body}</svg>`;
}
