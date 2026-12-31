import type { NumberParam, ParamDef, ParamValue, Params, SimMeta } from '../types';

/**
 * Parameter validation for simulations. Values come from the model, from the gallery and from
 * saved boards, so they are never trusted: unknown keys are dropped (after a near-miss match),
 * numbers are read in any common form, clamped to the range and snapped to the step, and missing
 * values take the default.
 */

export interface SanitizeReport {
  params: Params;
  /** Keys that matched no parameter. */
  dropped: string[];
  /** Keys whose value was out of range or unreadable and was moved to the nearest valid value. */
  clamped: string[];
}

const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';

/** Arabic-Indic digits and the Arabic decimal mark become plain ASCII. */
export function normalizeDigits(text: string): string {
  return text
    .replace(/[٠-٩]/g, (d) => String(ARABIC_DIGITS.indexOf(d)))
    .replace(/٫/g, '.')
    .replace(/،/g, ',');
}

/** Lower-case, letters and digits only. Used for near-miss key matching. */
export function normalizeKey(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9؀-ۿ]/g, '');
}

export function toNumber(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  const cleaned = normalizeDigits(value).replace(/[^0-9.+\-eE]/g, '');
  if (cleaned === '' || cleaned === '-' || cleaned === '+') return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

const TRUE_WORDS = new Set(['true', 'yes', 'on', '1', 'نعم', 'تشغيل', 'مفعل', 'شغال']);
const FALSE_WORDS = new Set(['false', 'no', 'off', '0', 'لا', 'إيقاف', 'ايقاف', 'مغلق']);

export function toBool(value: unknown): boolean | null {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  if (typeof value !== 'string') return null;
  const word = normalizeDigits(value).trim().toLowerCase();
  if (TRUE_WORDS.has(word)) return true;
  if (FALSE_WORDS.has(word)) return false;
  return null;
}

/** Snap a number to its step grid, then clamp it to the range. */
export function clampNumber(p: NumberParam, value: number): number {
  const snapped = p.step > 0 ? Math.round((value - p.min) / p.step) * p.step + p.min : value;
  const decimals = (p.step.toString().split('.')[1] ?? '').length;
  const fixed = Number(snapped.toFixed(Math.min(6, decimals)));
  return Math.min(p.max, Math.max(p.min, fixed));
}

export function defaultParams(meta: SimMeta): Params {
  const out: Params = {};
  for (const p of meta.params) out[p.key] = p.default;
  return out;
}

/** Find the parameter a model meant when the exact key is not used. */
function matchKey(defs: ParamDef[], raw: string): ParamDef | undefined {
  const k = normalizeKey(raw);
  if (!k) return undefined;
  const exact = defs.find((d) => normalizeKey(d.key) === k);
  if (exact) return exact;
  const byLabel = defs.find((d) => normalizeKey(d.label.en) === k || normalizeKey(d.label.ar) === k);
  if (byLabel) return byLabel;
  if (k.length < 3) return undefined;
  // Near miss: one contains the other ("initialAngle" for "angle", "angle_deg" for "angle").
  const hits = defs.filter((d) => {
    const dk = normalizeKey(d.key);
    return dk.length >= 3 && (dk.includes(k) || k.includes(dk));
  });
  return hits.length === 1 ? hits[0] : undefined;
}

function readValue(def: ParamDef, raw: unknown, clamped: string[]): ParamValue | null {
  if (def.kind === 'bool') return toBool(raw);
  const n = toNumber(raw);
  if (n === null) return null;
  const v = clampNumber(def, n);
  if (v !== n) clamped.push(def.key);
  return v;
}

/** Validate a raw parameter object against a simulation's definition. Never throws. */
export function sanitizeParams(meta: SimMeta, raw: unknown): SanitizeReport {
  const params = defaultParams(meta);
  const dropped: string[] = [];
  const clamped: string[] = [];
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { params, dropped, clamped };
  const seen = new Set<string>();
  for (const [rawKey, rawValue] of Object.entries(raw as Record<string, unknown>)) {
    const def = matchKey(meta.params, rawKey);
    if (!def) {
      dropped.push(rawKey);
      continue;
    }
    if (seen.has(def.key)) continue;
    const value = readValue(def, rawValue, clamped);
    if (value === null) {
      dropped.push(rawKey);
      continue;
    }
    seen.add(def.key);
    params[def.key] = value;
  }
  return { params, dropped, clamped };
}
