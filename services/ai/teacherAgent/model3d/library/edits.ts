/**
 * Edits a member makes to a ready-made library model on the board: colour, metal,
 * roughness, glow, opacity, part visibility, part transforms and rotate speed.
 * Pure data and functions only (no three.js), so the board, the agent tool, the
 * bake cache and the tests all share one definition.
 *
 * Shape: `parts` is keyed by the part (node) name inside the GLB. The key "*" means
 * every part. A named part overrides the "*" value field by field.
 */

export const EDIT_VERSION = 1;
export const MAX_EDIT_PARTS = 64;
export const MAX_PART_NAME = 80;
export const ROTATE_SPEED_MIN = 0.2;
export const ROTATE_SPEED_MAX = 3;
export const EDIT_HISTORY_LIMIT = 50;

export interface PartEdit {
  /** Base colour, #rrggbb. */
  color?: string;
  metalness?: number;
  roughness?: number;
  /** Glow colour, #rrggbb. */
  emissive?: string;
  emissiveIntensity?: number;
  opacity?: number;
  visible?: boolean;
  position?: [number, number, number];
  /** Degrees, applied in x, y, z order. */
  rotation?: [number, number, number];
  scale?: [number, number, number];
}

export interface ModelEdits {
  version: 1;
  /** Multiplier for the turntable spin, 0.2 to 3. Absent means 1. */
  rotateSpeed?: number;
  parts?: Record<string, PartEdit>;
}

export type EditResult<T = ModelEdits> = { ok: true; value: T } | { ok: false; error: string };

const PART_FIELDS = [
  'color',
  'metalness',
  'roughness',
  'emissive',
  'emissiveIntensity',
  'opacity',
  'visible',
  'position',
  'rotation',
  'scale',
] as const;
const HEX = /^#[0-9a-fA-F]{6}$/;

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function finiteIn(v: unknown, min: number, max: number): number | null {
  return typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : null;
}

function vec3In(v: unknown, min: number, max: number): [number, number, number] | null {
  if (!Array.isArray(v) || v.length !== 3) return null;
  const out = v.map((x) => finiteIn(x, min, max));
  if (out.some((x) => x === null)) return null;
  return out as [number, number, number];
}

/** Checks one part's overrides. Returns a clean copy with only the known fields. */
export function normalizePartEdit(raw: unknown, where = 'part'): EditResult<PartEdit> {
  if (!isPlainObject(raw)) return { ok: false, error: `${where} must be an object` };
  const unknown = Object.keys(raw).filter((k) => !(PART_FIELDS as readonly string[]).includes(k));
  if (unknown.length) return { ok: false, error: `${where} has unknown field ${unknown[0].slice(0, 30)}` };
  const out: PartEdit = {};
  if (raw.color !== undefined) {
    if (typeof raw.color !== 'string' || !HEX.test(raw.color)) return { ok: false, error: `${where}.color must be #rrggbb` };
    out.color = raw.color.toLowerCase();
  }
  if (raw.emissive !== undefined) {
    if (typeof raw.emissive !== 'string' || !HEX.test(raw.emissive)) return { ok: false, error: `${where}.emissive must be #rrggbb` };
    out.emissive = raw.emissive.toLowerCase();
  }
  const ranged: Array<[keyof PartEdit, number, number]> = [
    ['metalness', 0, 1],
    ['roughness', 0, 1],
    ['emissiveIntensity', 0, 4],
    ['opacity', 0, 1],
  ];
  for (const [key, min, max] of ranged) {
    if (raw[key] === undefined) continue;
    const n = finiteIn(raw[key], min, max);
    if (n === null) return { ok: false, error: `${where}.${key} must be between ${min} and ${max}` };
    (out as Record<string, number>)[key] = n;
  }
  if (raw.visible !== undefined) {
    if (typeof raw.visible !== 'boolean') return { ok: false, error: `${where}.visible must be true or false` };
    out.visible = raw.visible;
  }
  if (raw.position !== undefined) {
    const v = vec3In(raw.position, -10, 10);
    if (!v) return { ok: false, error: `${where}.position must be three numbers between -10 and 10` };
    out.position = v;
  }
  if (raw.rotation !== undefined) {
    const v = vec3In(raw.rotation, -360, 360);
    if (!v) return { ok: false, error: `${where}.rotation must be three degrees between -360 and 360` };
    out.rotation = v;
  }
  if (raw.scale !== undefined) {
    const v = vec3In(raw.scale, 0.05, 10);
    if (!v) return { ok: false, error: `${where}.scale must be three numbers between 0.05 and 10` };
    out.scale = v;
  }
  return { ok: true, value: out };
}

/** Validates a whole edit list from the agent or the popover. `undefined` means no edits. */
export function normalizeEdits(raw: unknown): EditResult {
  if (raw === undefined || raw === null) return { ok: true, value: { version: EDIT_VERSION } };
  if (!isPlainObject(raw)) return { ok: false, error: 'edits must be an object' };
  const unknown = Object.keys(raw).filter((k) => !['version', 'rotateSpeed', 'parts'].includes(k));
  if (unknown.length) return { ok: false, error: `edits has unknown field ${unknown[0].slice(0, 30)}` };
  if (raw.version !== undefined && raw.version !== EDIT_VERSION) return { ok: false, error: 'edits version must be 1' };
  const out: ModelEdits = { version: EDIT_VERSION };
  if (raw.rotateSpeed !== undefined) {
    const n = finiteIn(raw.rotateSpeed, ROTATE_SPEED_MIN, ROTATE_SPEED_MAX);
    if (n === null) return { ok: false, error: `rotateSpeed must be between ${ROTATE_SPEED_MIN} and ${ROTATE_SPEED_MAX}` };
    out.rotateSpeed = n;
  }
  if (raw.parts !== undefined) {
    if (!isPlainObject(raw.parts)) return { ok: false, error: 'parts must be an object keyed by part name' };
    const names = Object.keys(raw.parts);
    if (names.length > MAX_EDIT_PARTS) return { ok: false, error: `at most ${MAX_EDIT_PARTS} parts can be edited` };
    const parts: Record<string, PartEdit> = {};
    for (const name of names) {
      if (name.length === 0 || name.length > MAX_PART_NAME) return { ok: false, error: `part name must be 1 to ${MAX_PART_NAME} characters` };
      const p = normalizePartEdit(raw.parts[name], `parts.${name.slice(0, 30)}`);
      if (p.ok === false) return { ok: false, error: p.error };
      if (Object.keys(p.value).length > 0) parts[name] = p.value;
    }
    if (Object.keys(parts).length > 0) out.parts = parts;
  }
  return { ok: true, value: out };
}

/** Stable JSON: object keys sorted, so equal edits always give equal text. */
export function canonicalJson(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonicalJson).join(',')}]`;
  if (isPlainObject(v)) {
    return `{${Object.keys(v)
      .filter((k) => v[k] !== undefined)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonicalJson(v[k])}`)
      .join(',')}}`;
  }
  return JSON.stringify(v);
}

/** 53-bit string hash (cyrb53), hex. Fast and synchronous; not for security. */
export function hashText(text: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  const n = 4294967296 * (2097151 & h2) + (h1 >>> 0);
  return n.toString(16).padStart(14, '0');
}

/** Hash of the edits alone. Edits that differ only in key order or in empty overrides hash the same. */
export function editsHash(edits: ModelEdits | undefined): string {
  const clean = edits ? normalizeEdits(edits) : { ok: true as const, value: { version: EDIT_VERSION } as ModelEdits };
  if (clean.ok === false) throw new Error(clean.error);
  return hashText(canonicalJson(clean.value));
}

/** Key for the bake cache (IndexedDB) and the in-memory cache: model id plus edits. */
export function libraryCacheKey(modelId: string, edits: ModelEdits | undefined, engine = 'lib-1'): string {
  return `${engine}|${modelId}|${editsHash(edits)}`;
}

/** Merged override for one part: "*" first, then the named part on top. */
export function resolvePartEdit(edits: ModelEdits | undefined, partName: string): PartEdit {
  const all = edits?.parts?.['*'] ?? {};
  const own = edits?.parts?.[partName] ?? {};
  return { ...all, ...own };
}

export interface EditHistory {
  present: ModelEdits;
  past: ModelEdits[];
}

export function startHistory(edits: ModelEdits | undefined): EditHistory {
  return { present: edits ?? { version: EDIT_VERSION }, past: [] };
}

/** One member action is one step: call this once per swatch click or slider release. */
export function commitEdit(h: EditHistory, next: ModelEdits): EditHistory {
  if (canonicalJson(next) === canonicalJson(h.present)) return h;
  return { present: next, past: [...h.past, h.present].slice(-EDIT_HISTORY_LIMIT) };
}

export function undoEdit(h: EditHistory): EditHistory {
  if (h.past.length === 0) return h;
  return { present: h.past[h.past.length - 1], past: h.past.slice(0, -1) };
}
