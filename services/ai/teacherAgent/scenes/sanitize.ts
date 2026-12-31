import { baseCss, esc } from './svgKit';

/**
 * Strict sanitizer for model-written svg. It is token based, not DOM based: the output is
 * rebuilt from an allow-list, so nothing the model wrote is ever echoed back as-is.
 * Anything unsafe is rejected with a short reason; the board never renders raw markup.
 */

export const SVG_MAX_CHARS = 12000;
const MAX_ELEMENTS = 300;
const MAX_DEPTH = 20;
const MAX_ATTR_LEN = 300;

export const SVG_PRESETS = ['none', 'drawOn', 'float', 'pulse', 'popIn'] as const;
export type SvgPreset = (typeof SVG_PRESETS)[number];

const TAGS = new Set([
  'svg', 'g', 'path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon',
  'text', 'tspan', 'defs', 'linearGradient', 'radialGradient', 'stop',
]);
const TEXT_TAGS = new Set(['text', 'tspan']);
const SHAPE_TAGS = new Set(['path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon']);
const ATTRS = new Set([
  'viewBox', 'x', 'y', 'x1', 'y1', 'x2', 'y2', 'cx', 'cy', 'r', 'rx', 'ry', 'width', 'height',
  'd', 'points', 'fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin',
  'stroke-dasharray', 'stroke-dashoffset', 'stroke-opacity', 'fill-opacity', 'opacity',
  'transform', 'id', 'font-size', 'font-weight', 'font-family', 'text-anchor', 'offset',
  'stop-color', 'stop-opacity', 'gradientUnits', 'gradientTransform', 'pathLength',
]);
const LINK_ATTRS = new Set(['href', 'src', 'action', 'formaction', 'data', 'srcdoc', 'background', 'style', 'class']);

/** Opening or closing tag: group 1 = "/" for closing, 2 = name, 3 = attribute text, 4 = "/" for self-closing. */
const TAG_RE = /<(\/?)([A-Za-z][A-Za-z0-9_-]*)((?:\s+[^\s"'<>/=]+(?:\s*=\s*(?:"[^"<]*"|'[^'<]*'|[^\s"'<>=`]+))?)*)\s*(\/?)>/y;
const ATTR_RE = /([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"<]*)"|'([^'<]*)'|([^\s"'<>=`]+)))?/g;
const VALID_ENTITY = /&(?!(?:amp|lt|gt|quot|apos|#\d{1,6}|#x[0-9a-fA-F]{1,6});)/;

export type SanitizeResult =
  | { ok: true; markup: string; uid: string; elements: number; viewBox: string }
  | { ok: false; error: string };

function fail(error: string): SanitizeResult {
  return { ok: false, error };
}

function uidFor(seed: string): string {
  const clean = String(seed).toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 20);
  return `sv${clean || 'x'}`;
}

function safeName(name: string): string {
  return name.replace(/[^A-Za-z0-9]/g, '').slice(0, 20);
}

const VIEWBOX_RE = /^\s*-?\d+(?:\.\d+)?[\s,]+-?\d+(?:\.\d+)?[\s,]+\d+(?:\.\d+)?[\s,]+\d+(?:\.\d+)?\s*$/;

/** Checks one attribute value. Returns a reason when it is unsafe, otherwise null. */
function valueProblem(value: string): string | null {
  if (value.length > MAX_ATTR_LEN) return 'an attribute value is too long';
  if (value.includes('&')) return 'entities in attributes are not allowed';
  if (/javascript:|vbscript:|data:|expression\s*\(|@import|\\/i.test(value)) return 'an attribute value is not allowed';
  const withoutLocalRefs = value.replace(/url\(\s*#[A-Za-z0-9_-]+\s*\)/gi, '');
  if (/url\s*\(/i.test(withoutLocalRefs)) return 'external references are not allowed';
  return null;
}

export function sanitizeSvg(input: unknown, seed = 'svg', preset: SvgPreset = 'none'): SanitizeResult {
  if (typeof input !== 'string') return fail('svg must be text');
  if (input.length > SVG_MAX_CHARS) return fail('svg is too large');
  if (/<\s*[!?]/.test(input)) return fail('comments, declarations and processing instructions are not allowed');
  const uid = uidFor(seed);
  const body: string[] = [];
  const stack: string[] = [];
  let rootSeen = false;
  let rootDone = false;
  let elements = 0;
  let viewBox = '0 0 800 500';
  let pos = 0;

  while (pos < input.length) {
    const lt = input.indexOf('<', pos);
    const chunk = input.slice(pos, lt === -1 ? input.length : lt);
    if (chunk) {
      if (stack.length === 0 || rootDone) {
        if (chunk.trim()) return fail('only svg markup is allowed');
      } else {
        const parent = stack[stack.length - 1] ?? '';
        if (!TEXT_TAGS.has(parent)) {
          if (chunk.trim()) return fail('text is only allowed inside labels');
        } else {
          if (VALID_ENTITY.test(chunk)) return fail('unsupported character reference');
          body.push(chunk.replace(/>/g, '&gt;'));
        }
      }
    }
    if (lt === -1) break;
    TAG_RE.lastIndex = lt;
    const m = TAG_RE.exec(input);
    if (!m) return fail('malformed markup');
    pos = lt + m[0].length;
    const closing = m[1] === '/';
    const name = m[2] ?? '';
    const selfClosing = m[4] === '/';
    if (!TAGS.has(name)) return fail(`element "${safeName(name)}" is not allowed`);

    if (closing) {
      if (stack.length === 0 || stack[stack.length - 1] !== name) return fail('mismatched tags');
      stack.pop();
      if (name === 'svg' && stack.length === 0) rootDone = true;
      else if (name !== 'svg') body.push(`</${name}>`);
      continue;
    }

    if (!rootSeen) {
      if (name !== 'svg') return fail('the root element must be svg');
      rootSeen = true;
    } else if (name === 'svg') {
      return fail('nested svg is not allowed');
    } else if (rootDone) {
      return fail('only one svg root is allowed');
    }
    elements += 1;
    if (elements > MAX_ELEMENTS) return fail('svg has too many elements');
    if (stack.length >= MAX_DEPTH) return fail('svg is nested too deeply');

    const attrs: string[] = [];
    let extraClass = '';
    const attrText = m[3] || '';
    ATTR_RE.lastIndex = 0;
    let a: RegExpExecArray | null;
    while ((a = ATTR_RE.exec(attrText)) !== null) {
      const attrName = a[1] ?? '';
      const lower = attrName.toLowerCase();
      const raw = a[2] ?? a[3] ?? a[4] ?? '';
      if (lower.startsWith('on')) return fail('event handler attributes are not allowed');
      if (attrName.startsWith('xmlns')) continue;
      if (lower === 'style' || lower === 'class') continue;
      if (attrName.includes(':') || LINK_ATTRS.has(lower)) return fail('links and external references are not allowed');
      if (!ATTRS.has(attrName)) continue;
      const problem = valueProblem(raw);
      if (problem) return fail(problem);
      if (attrName === 'viewBox') {
        if (name === 'svg' && VIEWBOX_RE.test(raw)) viewBox = raw.trim().replace(/,/g, ' ').replace(/\s+/g, ' ');
        continue;
      }
      if (name === 'svg') continue;
      if (attrName === 'id') {
        if (!/^[A-Za-z][A-Za-z0-9_-]{0,40}$/.test(raw)) return fail('ids must be simple words');
        attrs.push(` id="${esc(`${uid}-${raw}`)}"`);
        continue;
      }
      const value = raw.replace(/url\(\s*#([A-Za-z0-9_-]+)\s*\)/gi, (_, ref: string) => `url(#${uid}-${ref})`);
      attrs.push(` ${attrName}="${esc(value)}"`);
    }
    if (name === 'svg') {
      stack.push(name);
      continue;
    }
    if (SHAPE_TAGS.has(name) && preset === 'drawOn') {
      attrs.push(' pathLength="1"');
      extraClass = ` class="draw"`;
    }
    body.push(`<${name}${attrs.join('')}${extraClass}${selfClosing ? '/' : ''}>`);
    if (selfClosing) {
      body.push('');
    } else {
      stack.push(name);
    }
    if (selfClosing) {
      // The tag was already emitted with "/>": nothing more to close.
      continue;
    }
  }

  if (!rootSeen || stack.length > 0 || !rootDone) return fail('svg is not complete');

  const presetClass = preset === 'float' || preset === 'pulse' || preset === 'popIn'
    ? { float: 'float', pulse: 'pulse', popIn: 'pop' }[preset]
    : '';
  const content = presetClass ? `<g class="${presetClass}">${body.join('')}</g>` : body.join('');
  const markup = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" width="100%" height="100%" preserveAspectRatio="xMidYMid meet">`
    + `<style>${baseCss(uid)}</style><g id="${uid}" style="--sp:1">${content}</g></svg>`;
  return { ok: true, markup, uid, elements, viewBox };
}

/** Error text for schema checks; null when the svg is safe to draw. */
export function svgProblem(input: unknown): string | null {
  const r = sanitizeSvg(input, 'check');
  return 'error' in r ? r.error : null;
}
