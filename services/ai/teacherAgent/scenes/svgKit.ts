/**
 * Shared drawing kit for the AI Teacher's illustrated scenes. Scenes are plain SVG
 * markup built from these helpers. Every scene gets its own id prefix, so its CSS,
 * gradients and filters never clash with another scene on the same board.
 *
 * Motion explains a process (a particle moves, a ray turns, a bubble rises). It is
 * scoped to the scene root and switched off for prefers-reduced-motion.
 */

export const SCENE_W = 800;
export const SCENE_H = 500;
export const SCENE_VIEWBOX = `0 0 ${SCENE_W} ${SCENE_H}`;
export const SCENE_FONT = "'Noto Sans Arabic','Cairo','Segoe UI',Tahoma,Arial,sans-serif";

export const PAL = {
  ink: '#0f172a',
  body: '#334155',
  leaf: '#22c55e',
  leafDark: '#15803d',
  leafLight: '#bbf7d0',
  stem: '#166534',
  sun: '#fbbf24',
  sunDeep: '#f97316',
  water: '#38bdf8',
  waterDeep: '#0369a1',
  red: '#ef4444',
  redDeep: '#b91c1c',
  blue: '#3b82f6',
  purple: '#8b5cf6',
  purpleLight: '#ddd6fe',
  pink: '#f9a8d4',
  soil: '#92400e',
  grey: '#94a3b8',
  greyDark: '#475569',
  white: '#ffffff',
  cream: '#fff7ed',
} as const;

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type Lang = 'ar' | 'en';
export type ParamValue = string | number | boolean;
type Attr = string | number | boolean | null | undefined;
export type Attrs = Record<string, Attr>;

const ENTITY: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export function esc(value: string | number): string {
  return String(value).replace(/[&<>"']/g, (c) => ENTITY[c] ?? c);
}

export function attrs(a: Attrs): string {
  let out = '';
  for (const [k, v] of Object.entries(a)) {
    if (v === undefined || v === null || v === false) continue;
    out += ` ${k}="${esc(v === true ? '' : v)}"`;
  }
  return out;
}

export function el(name: string, a: Attrs, inner?: string): string {
  return inner === undefined ? `<${name}${attrs(a)}/>` : `<${name}${attrs(a)}>${inner}</${name}>`;
}

export const grp = (a: Attrs, inner: string): string => el('g', a, inner);
export const circ = (cx: number, cy: number, r: number, fill: string, extra: Attrs = {}): string =>
  el('circle', { cx, cy, r, fill, ...extra });
export const ell = (cx: number, cy: number, rx: number, ry: number, fill: string, extra: Attrs = {}): string =>
  el('ellipse', { cx, cy, rx, ry, fill, ...extra });
export const rct = (x: number, y: number, w: number, h: number, rx: number, fill: string, extra: Attrs = {}): string =>
  el('rect', { x, y, width: w, height: h, rx, fill, ...extra });
export const pth = (d: string, extra: Attrs = {}): string => el('path', { d, ...extra });
export const lin = (x1: number, y1: number, x2: number, y2: number, stroke: string, width: number, extra: Attrs = {}): string =>
  el('line', { x1, y1, x2, y2, stroke, 'stroke-width': width, 'stroke-linecap': 'round', ...extra });

export function txt(x: number, y: number, value: string, o: { size?: number; fill?: string; weight?: number; anchor?: string; rtl?: boolean; extra?: Attrs } = {}): string {
  return el('text', {
    x,
    y,
    'font-size': o.size ?? 24,
    fill: o.fill ?? PAL.ink,
    'font-family': SCENE_FONT,
    'font-weight': o.weight ?? 700,
    'text-anchor': o.anchor ?? 'middle',
    direction: o.rtl ? 'rtl' : undefined,
    ...(o.extra ?? {}),
  }, esc(value));
}

/** Stagger for entrance animation: the element appears i * step seconds after the scene. */
export const stagger = (i: number, step = 0.12, base = 0): string => `--d:${(base + i * step).toFixed(2)}s`;

export function st(...parts: Array<string | undefined>): string {
  return parts.filter(Boolean).join(';');
}

export interface CanvasOptions {
  u: string;
  lang: Lang;
  speed: number;
  highlight: string;
  params: Record<string, ParamValue>;
  labels: Record<string, string>;
  dict: Record<string, [string, string]>;
}

/**
 * A scene under construction: collects markup, gradients, scoped CSS and the named
 * parts (which the teacher, the pointer and the camera can focus on).
 */
export class SceneCanvas {
  readonly u: string;
  readonly lang: Lang;
  readonly sp: number;
  readonly hl: string;
  readonly params: Record<string, ParamValue>;
  readonly parts: Record<string, Box> = {};
  /** Target points of callouts and tags, in scene coordinates, for leader lines and focus. */
  readonly anchors: Record<string, { x: number; y: number }> = {};
  readonly defs: string[] = [];
  readonly css: string[] = [];
  readonly body: string[] = [];
  private readonly dict: Record<string, [string, string]>;
  private readonly overrides: Record<string, string>;
  private calloutCount = 0;

  constructor(o: CanvasOptions) {
    this.u = o.u;
    this.lang = o.lang;
    this.sp = o.speed;
    this.hl = o.highlight;
    this.params = o.params;
    this.dict = o.dict;
    this.overrides = o.labels;
    this.defs.push(
      `<filter id="${this.id('shadow')}" x="-30%" y="-30%" width="160%" height="170%"><feDropShadow dx="0" dy="5" stdDeviation="6" flood-color="#0f172a" flood-opacity=".22"/></filter>`,
      `<filter id="${this.id('glow')}" x="-80%" y="-80%" width="260%" height="260%"><feGaussianBlur stdDeviation="9"/></filter>`,
      `<filter id="${this.id('soft')}" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="3"/></filter>`,
    );
  }

  id(name: string): string {
    return `${this.u}-${name}`;
  }

  url(name: string): string {
    return `url(#${this.id(name)})`;
  }

  add(markup: string): void {
    this.body.push(markup);
  }

  num(name: string, fallback: number): number {
    const v = this.params[name];
    return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
  }

  str(name: string, fallback: string): string {
    const v = this.params[name];
    return typeof v === 'string' && v.length > 0 ? v : fallback;
  }

  /** Visible text for a label key: a teacher override first, then the scene's own wording. */
  label(key: string): string {
    if (this.overrides[key]) return this.overrides[key];
    const pair = this.dict[key];
    if (pair) return this.lang === 'ar' ? pair[0] : pair[1];
    return key;
  }

  part(key: string, box: Box): void {
    this.parts[key] = box;
  }

  /** A short tag on a part (no leader line): a pill at (cx, cy) that also names the part. */
  tag(key: string, cx: number, cy: number, box: Box): void {
    this.parts[key] = box;
    this.anchors[key] = { x: box.x + box.w / 2, y: box.y + box.h / 2 };
    const hot = this.hl === key;
    const i = this.calloutCount;
    this.calloutCount += 1;
    this.add(this.pill(cx, cy, this.label(key), {
      size: 22,
      fill: hot ? '#fde047' : PAL.white,
      extra: { class: 'in', style: stagger(i, 0.12, 0.4), filter: this.url('shadow') },
    }));
  }

  /** A rounded label. (cx, cy) is its centre. */
  pill(cx: number, cy: number, value: string, o: { size?: number; fill?: string; ink?: string; extra?: Attrs } = {}): string {
    const size = o.size ?? 24;
    const w = Math.round(value.length * size * 0.58 + 30);
    const h = Math.round(size * 1.9);
    const inner = rct(cx - w / 2, cy - h / 2, w, h, h / 2, o.fill ?? PAL.white, { filter: this.url('shadow') })
      + txt(cx, cy + size * 0.35, value, { size, fill: o.ink ?? PAL.ink });
    return grp(o.extra ?? {}, inner);
  }

  /**
   * A labelled callout: a leader line from the label to a target, a dot on the target,
   * and the part box the label names. The highlighted part gets a glowing ring.
   */
  callout(key: string, cx: number, cy: number, tx: number, ty: number, o: { box?: Box; color?: string; size?: number } = {}): void {
    const color = o.color ?? PAL.ink;
    const hot = this.hl === key;
    const i = this.calloutCount;
    this.calloutCount += 1;
    this.parts[key] = o.box ?? { x: tx - 18, y: ty - 18, w: 36, h: 36 };
    this.anchors[key] = { x: tx, y: ty };
    this.add(pth(`M${cx} ${cy}L${tx} ${ty}`, {
      class: 'draw',
      pathLength: 1,
      fill: 'none',
      stroke: color,
      'stroke-opacity': 0.55,
      'stroke-width': 2.5,
      'stroke-linecap': 'round',
      style: stagger(i, 0.15, 0.3),
    }));
    if (hot) this.add(circ(tx, ty, 22, '#fde047', { class: 'hl', filter: this.url('glow') }));
    this.add(circ(tx, ty, 6, color, { class: 'in', style: stagger(i, 0.15, 0.5) }));
    this.add(this.pill(cx, cy, this.label(key), {
      size: o.size ?? 24,
      fill: hot ? '#fde047' : PAL.white,
      extra: { class: 'in', style: stagger(i, 0.15, 0.2), filter: this.url('shadow') },
    }));
  }
}

/** A linear or radial gradient, defined once per canvas. Returns its url(). */
export function grad(c: SceneCanvas, name: string, stops: Array<[number, string]>, radial = false): string {
  const id = c.id(name);
  if (!c.defs.some((d) => d.includes(`id="${id}"`))) {
    const s = stops.map(([o, col]) => `<stop offset="${o}" stop-color="${col}"/>`).join('');
    c.defs.push(radial
      ? `<radialGradient id="${id}">${s}</radialGradient>`
      : `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">${s}</linearGradient>`);
  }
  return `url(#${id})`;
}

export function skyBackground(c: SceneCanvas, top: string, bottom: string): string {
  const fill = grad(c, 'sky', [[0, top], [1, bottom]]);
  return rct(0, 0, SCENE_W, SCENE_H, 0, fill, { class: 'in' });
}

/** Soft rolling hill across the bottom: a far layer and a near layer give depth. */
export function hill(baseY: number, amp: number, fill: string, phase = 0, extra: Attrs = {}): string {
  const p = phase;
  const d = `M-20 ${baseY} C${120 + p} ${baseY - amp} ${260 + p} ${baseY + amp * 0.4} ${400} ${baseY - amp * 0.2} S${700 - p} ${baseY - amp} 820 ${baseY - amp * 0.3} L820 520 L-20 520Z`;
  return pth(d, { fill, ...extra });
}

/** A cloud: a few overlapping puffs, drawn in one group that can drift. */
export function cloud(cx: number, cy: number, s: number, extra: Attrs = {}): string {
  const puffs = [
    circ(cx - 40 * s, cy + 6 * s, 28 * s, PAL.white),
    circ(cx, cy - 10 * s, 40 * s, PAL.white),
    circ(cx + 42 * s, cy + 4 * s, 30 * s, PAL.white),
    rct(cx - 68 * s, cy + 6 * s, 136 * s, 30 * s, 15 * s, PAL.white),
  ].join('');
  return grp({ filter: undefined, class: 'drift', ...extra }, puffs);
}

/** A leaf from its base point. The midrib is drawn as a lighter line. */
export function leaf(x: number, y: number, len: number, width: number, angle: number, fill: string, extra: Attrs = {}): string {
  const w = width / 2;
  const body = pth(`M0 0C${len * 0.25} ${-w} ${len * 0.75} ${-w} ${len} 0C${len * 0.75} ${w} ${len * 0.25} ${w} 0 0Z`, { fill });
  const vein = lin(len * 0.08, 0, len * 0.86, 0, PAL.white, 2.5, { 'stroke-opacity': 0.55 });
  // The transform sits on the outer group so a CSS animation class on the inner group never overrides it.
  return grp({ transform: `translate(${x} ${y}) rotate(${angle})` }, grp(extra, body + vein));
}

/** Animated particles moving along a path. They fade in and out at the ends. */
export function flowDots(c: SceneCanvas, o: { path: string; n: number; dur: number; r: number; fill: string; stroke?: string; glyph?: string; textColor?: string }): string {
  const dur = Math.max(0.6, o.dur / c.sp);
  const out: string[] = [];
  for (let i = 0; i < o.n; i += 1) {
    const begin = -(dur * i) / o.n;
    const motion = `<animateMotion dur="${dur.toFixed(2)}s" repeatCount="indefinite" begin="${begin.toFixed(2)}s" path="${esc(o.path)}" rotate="auto"/>`;
    const fade = `<animate attributeName="opacity" values="0;1;1;0" keyTimes="0;0.12;0.88;1" dur="${dur.toFixed(2)}s" repeatCount="indefinite" begin="${begin.toFixed(2)}s"/>`;
    const dot = circ(0, 0, o.r, o.fill, { stroke: o.stroke ?? PAL.white, 'stroke-width': 2 });
    const glyph = o.glyph ? txt(0, 4, o.glyph, { size: o.r * 1.1, fill: o.textColor ?? PAL.white }) : '';
    out.push(`<g class="particle" opacity="0">${dot}${glyph}${motion}${fade}</g>`);
  }
  return out.join('');
}

/** Scoped motion and the reduced-motion switch-off. Selectors are prefixed with the scene id. */
export function baseCss(u: string): string {
  const s = `#${u}`;
  return [
    `${s} .in{animation:sc-in calc(.9s / var(--sp,1)) ease both;animation-delay:var(--d,0s)}`,
    `${s} .float{animation:sc-float calc(6s / var(--sp,1)) ease-in-out infinite}`,
    `${s} .bob{animation:sc-bob calc(3s / var(--sp,1)) ease-in-out infinite}`,
    `${s} .spin{transform-box:fill-box;transform-origin:center;animation:sc-spin calc(var(--T,24s) / var(--sp,1)) linear infinite}`,
    `${s} .spinr{transform-box:fill-box;transform-origin:center;animation:sc-spin calc(var(--T,24s) / var(--sp,1)) linear infinite reverse}`,
    `${s} .orb{transform-box:view-box;animation:sc-spin calc(var(--T,20s) / var(--sp,1)) linear infinite}`,
    `${s} .sway{transform-box:view-box;animation:sc-sway calc(5s / var(--sp,1)) ease-in-out infinite}`,
    `${s} .drift{animation:sc-drift calc(26s / var(--sp,1)) ease-in-out infinite}`,
    `${s} .pulse{transform-box:fill-box;transform-origin:center;animation:sc-pulse calc(2.4s / var(--sp,1)) ease-in-out infinite}`,
    `${s} .pop{transform-box:fill-box;transform-origin:center;animation:sc-pop calc(.6s / var(--sp,1)) cubic-bezier(.3,1.5,.5,1) both;animation-delay:var(--d,0s)}`,
    `${s} .hl{animation:sc-glow calc(1.6s / var(--sp,1)) ease-in-out infinite}`,
    `${s} .flow{stroke-dasharray:10 12;animation:sc-flow calc(1.1s / var(--sp,1)) linear infinite}`,
    `${s} .draw{stroke-dasharray:1;stroke-dashoffset:1;animation:sc-draw calc(1.2s / var(--sp,1)) ease forwards;animation-delay:var(--d,0s)}`,
    `${s} .jig{animation:sc-jig calc(var(--T,1.6s) / var(--sp,1)) ease-in-out infinite}`,
    `${s} .tw{animation:sc-tw calc(var(--T,3s) / var(--sp,1)) ease-in-out infinite}`,
    `${s} .fall{animation:sc-fall calc(var(--T,1.6s) / var(--sp,1)) linear infinite;animation-delay:var(--d,0s)}`,
    `${s} .slide{animation:sc-slide calc(var(--T,4s) / var(--sp,1)) ease-in-out infinite}`,
    `@media (prefers-reduced-motion: reduce){${s} *{animation:none!important}${s} .particle{display:none}${s} .draw{stroke-dasharray:none;stroke-dashoffset:0}}`,
    '@keyframes sc-in{from{opacity:0}to{opacity:1}}',
    '@keyframes sc-float{0%,100%{transform:translateY(0)}50%{transform:translateY(-8px)}}',
    '@keyframes sc-bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-4px)}}',
    '@keyframes sc-spin{to{transform:rotate(360deg)}}',
    '@keyframes sc-sway{0%,100%{transform:rotate(-6deg)}50%{transform:rotate(6deg)}}',
    '@keyframes sc-drift{0%,100%{transform:translateX(-14px)}50%{transform:translateX(14px)}}',
    '@keyframes sc-pulse{0%,100%{transform:scale(1)}50%{transform:scale(1.06)}}',
    '@keyframes sc-pop{from{transform:scale(0);opacity:0}to{transform:scale(1);opacity:1}}',
    '@keyframes sc-glow{0%,100%{opacity:.35}50%{opacity:1}}',
    '@keyframes sc-flow{from{stroke-dashoffset:22}to{stroke-dashoffset:0}}',
    '@keyframes sc-draw{to{stroke-dashoffset:0}}',
    '@keyframes sc-jig{0%,100%{transform:translate(0,0)}50%{transform:translate(var(--jx,3px),var(--jy,3px))}}',
    '@keyframes sc-tw{0%,100%{opacity:.25}50%{opacity:1}}',
    '@keyframes sc-fall{0%{transform:translateY(0);opacity:0}15%{opacity:1}100%{transform:translateY(var(--fall,200px));opacity:0}}',
    '@keyframes sc-slide{0%,100%{transform:translateX(0)}50%{transform:translateX(var(--sx,20px))}}',
  ].join('');
}

/** Final markup: a scoped style block and one group holding everything. */
export function renderCanvas(c: SceneCanvas): string {
  return `<style>${baseCss(c.u)}${c.css.join('')}</style>`
    + `<g id="${c.u}" style="--sp:${c.sp}"><defs>${c.defs.join('')}</defs>${c.body.join('')}</g>`;
}
