/**
 * Maps near-miss model output onto the schema the executor accepts.
 * Small free models often write "op" for "type", "sticky" for "note", "points" for
 * "items", "middle" for "center", or "slides" for "pages". Each mapping here is a
 * closest-match rename only; nothing is invented. Anything unknown is returned
 * unchanged so the schema still drops it.
 */
import { isRegionName } from './layout';

type Obj = Record<string, unknown>;

const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const keyOf = (s: string) => s.toLowerCase().replace(/[\s_\-.]/g, '');

/** Every action name the schema accepts, keyed by its spelling-free form (mind_map, MINDMAP, Mind Map all match). */
const CANONICAL_TYPES = ['text', 'note', 'shape', 'arrow', 'card', 'mindMap', 'flow', 'process', 'timeline', 'cycle',
  'comparison', 'numberLine', 'formula', 'solve', 'plot', 'chart', 'fraction', 'geometry', 'venn', 'quiz', 'infographic',
  'graph', 'image', 'scene', 'svg', 'simulation', 'motion', 'canvas', 'camera.focus', 'camera.zoom', 'camera.pan',
  'camera.fit', 'update', 'move', 'delete', 'arrange', 'align', 'resize', 'restyle', 'replaceText', 'duplicate', 'swap',
  'group', 'layer', 'annotate', 'clearRegion', 'undoLast', 'addPage'];
const CANON_BY_KEY: Record<string, string> = Object.fromEntries(CANONICAL_TYPES.map((n) => [keyOf(n), n]));

const CARD_KINDS = new Set(['title', 'concept', 'definition', 'example', 'steps', 'bullets', 'summary']);
const KIND_ALIAS: Record<string, string> = {
  list: 'bullets', points: 'bullets', point: 'bullets', bullet: 'bullets',
  fact: 'concept', idea: 'concept', heading: 'title', intro: 'title', lesson: 'title',
  question: 'example', examples: 'example', definitions: 'definition',
  step: 'steps', procedure: 'steps', conclusion: 'summary', recap: 'summary',
};

const TYPE_MAP: Record<string, string> = {
  text: 'text', write: 'text', writing: 'text', label: 'text', paragraph: 'text', caption: 'text',
  note: 'note', sticky: 'note', stickynote: 'note', postit: 'note',
  shape: 'shape',
  arrow: 'arrow', line: 'arrow', connector: 'arrow', pointer: 'arrow',
  card: 'card', title: 'card', concept: 'card', definition: 'card', example: 'card', bullets: 'card', list: 'card', summary: 'card',
  flow: 'flow', flowchart: 'flow',
  update: 'update', edit: 'update', change: 'update',
  move: 'move', shift: 'move',
  delete: 'delete', remove: 'delete', erase: 'delete',
  arrange: 'arrange', distribute: 'arrange',
  align: 'align',
  addpage: 'addPage', page: 'addPage', newpage: 'addPage', slide: 'addPage', addslide: 'addPage', newslide: 'addPage',
  mindmap: 'mindMap', map: 'mindMap',
  process: 'process', procedure: 'process',
  timeline: 'timeline', events: 'timeline',
  comparison: 'comparison', compare: 'comparison', table: 'comparison',
  numberline: 'numberLine',
  graph: 'graph',
  chart: 'chart', charts: 'chart', bar: 'chart', pie: 'chart', barchart: 'chart', piechart: 'chart', linechart: 'chart',
  plot: 'plot', functionplot: 'plot', curve: 'plot', function: 'plot',
  formula: 'formula', equation: 'formula', math: 'formula', expression: 'formula',
  solve: 'solve', solution: 'solve', workedexample: 'solve', solving: 'solve',
  fraction: 'fraction', fractions: 'fraction',
  geometry: 'geometry', figure: 'geometry', solid: 'geometry', shape3d: 'geometry',
  infographic: 'infographic', infograph: 'infographic', info: 'infographic', stat: 'infographic', fact: 'infographic',
  quiz: 'quiz', question: 'quiz', mcq: 'quiz', multiplechoice: 'quiz',
  venn: 'venn', venndiagram: 'venn',
  cycle: 'cycle', loop: 'cycle',
  image: 'image', picture: 'image', illustration: 'image',
  camerafocus: 'camera.focus', focus: 'camera.focus',
  camerafit: 'camera.fit', fit: 'camera.fit',
  camerazoom: 'camera.zoom', zoom: 'camera.zoom',
  camerapan: 'camera.pan', pan: 'camera.pan',
  motion: 'motion', animate: 'motion', animation: 'motion',
  model3d: 'model3d', model: 'model3d', threed: 'model3d', '3dmodel': 'model3d', threedmodel: 'model3d', animatedmodel: 'model3d',
};

const SHAPES: Record<string, string> = {
  rect: 'rect', rectangle: 'rect', square: 'rect', box: 'rect',
  ellipse: 'ellipse', circle: 'ellipse', oval: 'ellipse',
  triangle: 'triangle', diamond: 'diamond',
};

const REGION_ALIAS: Record<string, string> = {
  middle: 'center', centre: 'center', mid: 'center', middlecenter: 'center',
  top: 'title', header: 'title', heading: 'title', topcenter: 'title',
  main: 'body', content: 'body', maintext: 'body',
  whole: 'full', all: 'full', page: 'full', entire: 'full',
  bottom: 'below', footer: 'below', bottomcenter: 'below',
  topleft: 'top-left', topright: 'top-right', bottomleft: 'bottom-left', bottomright: 'bottom-right',
  العنوان: 'title', يمين: 'right', اليمين: 'right', يسار: 'left', اليسار: 'left',
  وسط: 'center', الوسط: 'center', المحتوى: 'body', الكل: 'full',
  أسفل: 'below', اسفل: 'below', الأسفل: 'below', الاسفل: 'below',
};

export function normalizeRegion(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  const alias = REGION_ALIAS[keyOf(trimmed)];
  if (alias) return alias;
  const lower = trimmed.toLowerCase();
  return isRegionName(lower) ? lower : value;
}

function firstString(...values: unknown[]): string | undefined {
  for (const v of values) {
    if (typeof v === 'string' && v.trim()) return v.trim();
    if (typeof v === 'number') return String(v);
  }
  return undefined;
}

function stringList(value: unknown): string[] | undefined {
  if (typeof value === 'string') return value.trim() ? [value.trim()] : undefined;
  if (!Array.isArray(value)) return undefined;
  const out: string[] = [];
  for (const item of value) {
    const text = isObj(item) ? firstString(item.text, item.label, item.title, item.name, item.point) : firstString(item);
    if (text) out.push(text);
  }
  return out;
}

function pickDefined(o: Obj, key: string, value: unknown) {
  if (value !== undefined) o[key] = value;
}

/** Map one action with near-miss type or field names onto the schema names. */
export function normalizeAction(input: unknown): unknown {
  if (!isObj(input)) return input;
  let raw: Obj = input;
  // Some models wrap one action as {"card": {...}}: move the name into "type".
  const wrapKeys = Object.keys(raw);
  const wrapKey = wrapKeys.length === 1 ? wrapKeys[0] : undefined;
  const inner = wrapKey === undefined ? undefined : raw[wrapKey];
  if (wrapKey !== undefined && isObj(inner)) {
    const wk = keyOf(wrapKey);
    if (TYPE_MAP[wk] || wk === "card" || wk === "shape") return normalizeAction({ type: wrapKey, ...inner });
  }
  const typeValue = raw.type ?? raw.op ?? raw.action ?? raw.kind;
  if (typeof typeValue !== 'string') return raw;
  // Any spelling of a known action name becomes its exact name before the rest of the rules run.
  const canonical = CANON_BY_KEY[keyOf(typeValue)];
  if (canonical && raw.type !== canonical) raw = { ...raw, type: canonical };
  const key = keyOf(typeValue);
  const o: Obj = { ...raw };
  delete o.op;
  delete o.action;

  const kindKey = CARD_KINDS.has(key) ? key : KIND_ALIAS[key];
  if (key === 'card' || kindKey) {
    o.type = 'card';
    const requested = typeof raw.kind === 'string' ? keyOf(raw.kind) : '';
    const kind = requested && (CARD_KINDS.has(requested) ? requested : KIND_ALIAS[requested]);
    o.kind = kind || kindKey || 'concept';
    pickDefined(o, 'title', firstString(raw.title, raw.heading, raw.name, raw.label));
    pickDefined(o, 'body', firstString(raw.body, raw.text, raw.content, raw.say, raw.description, raw.explanation));
    pickDefined(o, 'items', stringList(raw.items ?? raw.points ?? raw.bullets ?? raw.list ?? raw.steps));
  } else if (SHAPES[key] || key === 'shape') {
    const fromField = typeof raw.shape === 'string' ? SHAPES[keyOf(raw.shape)] : undefined;
    const shape = fromField ?? SHAPES[key];
    if (!shape) return raw;
    o.type = 'shape';
    o.shape = shape;
    pickDefined(o, 'label', firstString(raw.label, raw.text));
  } else {
    const canonical = TYPE_MAP[key];
    if (!canonical) return raw;
    o.type = canonical;
    if (canonical === 'text' || canonical === 'note' || canonical === 'update') {
      pickDefined(o, 'text', firstString(raw.text, raw.label, raw.content, raw.value));
    }
    if (canonical === 'addPage') pickDefined(o, 'title', firstString(raw.title, raw.name));
    if (canonical === 'process' || canonical === 'cycle') {
      pickDefined(o, 'steps', stringList(raw.steps ?? raw.items ?? raw.points));
    }
    if (canonical === 'timeline') pickDefined(o, 'events', stringList(raw.events ?? raw.items ?? raw.steps ?? raw.points));
    if (canonical === 'mindMap') {
      pickDefined(o, 'center', firstString(raw.center, raw.centerLabel, raw.title, raw.topic));
      if (!Array.isArray(raw.branches) && Array.isArray(raw.nodes)) {
        o.branches = raw.nodes.map((n) => ({ label: isObj(n) ? firstString(n.label, n.text, n.name) : firstString(n), children: [] }));
      }
      if (Array.isArray(o.branches)) {
        o.branches = o.branches.map((b) => {
          if (typeof b === 'string') return { label: b, children: [] };
          if (isObj(b)) return { ...b, label: firstString(b.label, b.text, b.name), children: Array.isArray(b.children) ? b.children : [] };
          return b;
        });
      }
    }
    if (canonical.startsWith('camera.')) {
      pickDefined(o, 'id', firstString(raw.id, raw.target, raw.elementId));
      if (raw.last === undefined && raw.target === 'last') o.last = true;
      pickDefined(o, 'zoom', raw.zoom ?? raw.level ?? raw.scale);
    }
  }
  if (o.region !== undefined) o.region = normalizeRegion(o.region);
  return o;
}

/** Accept a bare array, or an envelope that calls its list "action", "ops" or "operations". */
export function normalizeEnvelope(value: unknown): unknown {
  if (Array.isArray(value)) return { explanation: '', actions: value };
  if (!isObj(value)) return value;
  if (Array.isArray(value.actions)) return value;
  const alt = value.action ?? value.ops ?? value.operations ?? value.commands;
  const actions = Array.isArray(alt) ? alt : isObj(value.actions) ? [value.actions] : undefined;
  if (!actions) return value;
  return {
    ...value,
    explanation: firstString(value.explanation, value.message, value.summary, value.reply) ?? '',
    actions,
  };
}

/** Accept pages under "slides", "sections", "steps" or "parts", and points under "items" or "bullets". */
export function normalizePlan(value: unknown): unknown {
  if (!isObj(value)) return value;
  const pages = value.pages ?? value.slides ?? value.sections ?? value.steps ?? value.parts;
  if (!Array.isArray(pages)) return value;
  return {
    ...value,
    title: firstString(value.title, value.lesson, value.topic, value.name) ?? value.title,
    pages: pages.map((page) => {
      if (typeof page === 'string') return { title: page, points: [page] };
      if (!isObj(page)) return page;
      const points = stringList(page.points ?? page.items ?? page.bullets ?? page.content ?? page.details ?? page.facts);
      return {
        ...page,
        title: firstString(page.title, page.name, page.heading, page.topic) ?? page.title,
        points: points ?? page.points,
      };
    }),
  };
}
