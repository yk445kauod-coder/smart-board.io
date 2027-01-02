import { SCENE_H, SCENE_VIEWBOX, SCENE_W, SceneCanvas, esc, renderCanvas, type Box, type Lang, type ParamValue } from './svgKit';
import { SCENE_SPECS as LIBRARY_SPECS } from './library';
import { RICH_SCENE_SPECS } from './richLibrary';

/** Every scene the chooser knows: plain kits first, then rich kits (earlier wins keyword ties). */
const ALL_SCENE_SPECS: SceneSpec[] = [...LIBRARY_SPECS, ...RICH_SCENE_SPECS];
import type { ParamSpec, SceneSpec } from './types';

export type SceneParams = Record<string, ParamValue>;
export type ParseResult = { ok: true; id: string; params: SceneParams } | { ok: false; error: string };
export interface SceneRender {
  markup: string;
  parts: Record<string, Box>;
  anchors: Record<string, { x: number; y: number }>;
}

/** Parameters every scene accepts. */
const COMMON: Record<string, ParamSpec> = {
  lang: { kind: 'string', max: 2, default: 'ar', values: ['ar', 'en'] },
  speed: { kind: 'number', min: 0.5, max: 2, default: 1 },
  highlight: { kind: 'string', max: 40, default: '' },
  labels: { kind: 'string', max: 600, default: '' },
};

const BY_ID = new Map<string, SceneSpec>(ALL_SCENE_SPECS.map((s) => [s.id, s]));

export function listSceneIds(): string[] {
  return ALL_SCENE_SPECS.map((s) => s.id);
}

export function sceneSpec(id: string): SceneSpec | undefined {
  return BY_ID.get(id);
}

/** Compact list for the agent prompt: ids, what each is, and the parameters it takes. */
export function sceneSummaryForPrompt(): string {
  const lines = ALL_SCENE_SPECS.map((s) => {
    const extra = Object.keys(s.params ?? {});
    return `${s.id} (${s.title[1].toLowerCase()}${extra.length ? `; ${extra.join(', ')}` : ''})`;
  });
  return `${lines.join('; ')}. Common params: lang ar|en, speed 0.5-2, highlight <part name>, labels "key=text;key=text".`;
}

/** Validate and normalise the params for one scene. Unknown keys are ignored; bad types are errors. */
export function parseSceneParams(id: string, raw: unknown): ParseResult {
  const spec = BY_ID.get(id);
  if (!spec) return { ok: false, error: `unknown scene "${String(id).slice(0, 40)}"` };
  const input: Record<string, unknown> = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const all: Record<string, ParamSpec> = { ...COMMON, ...(spec.params ?? {}) };
  const out: SceneParams = {};
  for (const [name, p] of Object.entries(all)) {
    const v = input[name];
    if (v === undefined || v === null || v === '') {
      out[name] = p.default;
      continue;
    }
    if (p.kind === 'number') {
      const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v) : Number.NaN;
      if (!Number.isFinite(n)) return { ok: false, error: `parameter "${name}" must be a number` };
      out[name] = Math.min(p.max, Math.max(p.min, n));
    } else if (p.kind === 'boolean') {
      if (typeof v === 'boolean') out[name] = v;
      else if (v === 'true' || v === 'false') out[name] = v === 'true';
      else return { ok: false, error: `parameter "${name}" must be true or false` };
    } else {
      if (typeof v !== 'string' && typeof v !== 'number') return { ok: false, error: `parameter "${name}" must be text` };
      const s = String(v).trim().slice(0, p.max);
      out[name] = p.values && !p.values.includes(s) ? p.default : s;
    }
  }
  return { ok: true, id, params: out };
}

/** "key=text;key2=text2". Keys are lowercase words; text is trimmed and capped. */
export function parseLabels(raw: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const pair of raw.split(';')) {
    const at = pair.indexOf('=');
    if (at < 1) continue;
    const key = pair.slice(0, at).trim();
    const text = pair.slice(at + 1).trim().slice(0, 40);
    if (/^[a-z0-9_]{1,24}$/.test(key) && text) out[key] = text;
  }
  return out;
}

/** A DOM-safe id prefix for one scene instance. Built from the node id, so two scenes never clash. */
export function sceneUid(seed: string): string {
  const clean = String(seed).toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 20);
  return `sc${clean || 'x'}`;
}

/** Draw a scene. Returns the full svg markup and the named part boxes (for focus). */
export function renderScene(id: string, params: SceneParams, seed: string): SceneRender | null {
  const spec = BY_ID.get(id);
  if (!spec) return null;
  const lang: Lang = params.lang === 'en' ? 'en' : 'ar';
  const speedRaw = typeof params.speed === 'number' ? params.speed : 1;
  const canvas = new SceneCanvas({
    u: sceneUid(seed),
    lang,
    speed: Math.min(2, Math.max(0.5, speedRaw)),
    highlight: typeof params.highlight === 'string' ? params.highlight : '',
    params,
    labels: parseLabels(typeof params.labels === 'string' ? params.labels : ''),
    dict: spec.labels,
  });
  spec.build(canvas);
  const markup = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${SCENE_VIEWBOX}" width="100%" height="100%" preserveAspectRatio="xMidYMid meet" role="img" aria-label="${esc(spec.title[lang === 'en' ? 1 : 0])}">`
    + renderCanvas(canvas) + '</svg>';
  return { markup, parts: canvas.parts, anchors: canvas.anchors };
}

/** Box of one named part in the scene's own coordinates (0..800, 0..500). */
export function scenePartBox(id: string, params: SceneParams, part: string): Box | undefined {
  return renderScene(id, params, 'probe')?.parts[part];
}

/** Picks the scene whose keywords appear most often in the text. Null when none match. */
export function matchSceneFromText(text: string): string | null {
  const hay = String(text || '').toLowerCase();
  let best: { id: string; score: number } | null = null;
  for (const spec of ALL_SCENE_SPECS) {
    let score = 0;
    for (const word of spec.keywords) {
      if (word && hay.includes(word.toLowerCase())) score += 1;
    }
    if (score > 0 && (!best || score > best.score)) best = { id: spec.id, score };
  }
  return best ? best.id : null;
}

export const SCENE_DIMENSIONS = { w: SCENE_W, h: SCENE_H };
