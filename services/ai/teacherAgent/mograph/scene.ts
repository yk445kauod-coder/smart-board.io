/**
 * DOM scene for one motion spec. Builds one element per layer, registers its
 * tracks on a Timeline, and writes the sampled values each frame. Writes are
 * cached per element so unchanged values cost nothing. Particles share one
 * canvas. Overlay layers animate existing board nodes instead of a stage.
 */

import { cumulativeLengths, flattenPath, morphPoints, pointAt, pointsToPath, resample, type Pt } from './paths';
import { QualityScaler, type QualityLevel } from './quality';
import type {
  ArrowLayer, BarLayer, CounterLayer, DrawLayer, GlowLayer, Layer, MorphLayer, MotionSpec,
  OverlayLayer, ParticleLayer, RingLayer, ShapeLayer, TextLayer, WipeLayer,
} from './spec';
import { splitParts } from './text';
import { Timeline, type BeatEvent, type Box } from './timeline';

export interface MountOptions {
  reducedMotion?: boolean;
  autoplay?: boolean;
  overlay?: boolean;
  overlayRoot?: HTMLElement | null;
}

export interface SceneHandle {
  readonly timeline: Timeline;
  play(): void;
  pause(): void;
  seek(ms: number): void;
  restart(): void;
  setSpeed(s: number): void;
  onBeat(cb: (e: BeatEvent) => void): () => void;
  onEnd(cb: () => void): () => void;
  quality(): QualityLevel;
  destroy(): void;
}

type Vals = Map<string, number>;
type Renderer = (local: number, m: Vals) => void;

interface Ctx {
  tl: Timeline;
  w: Writer;
  stage: HTMLElement;
  W: number;
  H: number;
  canvas: CanvasRenderingContext2D | null;
  overlayRoot: HTMLElement | null;
  quality: () => QualityLevel;
  touched: HTMLElement[];
  sweeps: HTMLElement[];
}

const FONT = "'IBM Plex Sans Arabic', Cairo, sans-serif";
const SVG_NS = 'http://www.w3.org/2000/svg';

/** Caches the last value written per element and property, so unchanged values skip the DOM. */
class Writer {
  private memo = new WeakMap<object, Map<string, string>>();

  private same(target: object, key: string, value: string): boolean {
    let m = this.memo.get(target);
    if (!m) {
      m = new Map();
      this.memo.set(target, m);
    }
    if (m.get(key) === value) return true;
    m.set(key, value);
    return false;
  }

  style(el: HTMLElement | SVGElement, prop: string, value: string): void {
    if (this.same(el, `s:${prop}`, value)) return;
    if (value === '') el.style.removeProperty(prop);
    else el.style.setProperty(prop, value);
  }

  attr(el: Element, name: string, value: string): void {
    if (this.same(el, `a:${name}`, value)) return;
    el.setAttribute(name, value);
  }

  text(el: Node, value: string): void {
    if (this.same(el, 't:', value)) return;
    el.textContent = value;
  }
}

const clamp01 = (v: number): number => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0);
const r3 = (v: number): string => String(Math.round((Number.isFinite(v) ? v : 0) * 1000) / 1000);
const val = (m: Vals, key: string, dflt: number): number => m.get(key) ?? dflt;
const inOf = (m: Vals, id: string): number => clamp01(val(m, `${id}.in`, 1));
const outOf = (m: Vals, id: string): number => clamp01(val(m, `${id}.out`, 1));

function mulberry32(seed: number): () => number {
  let a = (seed >>> 0) || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function div(css: string): HTMLDivElement {
  const d = document.createElement('div');
  d.style.cssText = css;
  return d;
}

function svgEl(tag: string, attrs: Record<string, string>): SVGElement {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  return el;
}

function svgRoot(W: number, H: number): SVGSVGElement {
  const s = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, width: String(W), height: String(H) }) as SVGSVGElement;
  s.style.cssText = `position:absolute;left:0;top:0;width:${W}px;height:${H}px;overflow:visible;pointer-events:none`;
  return s;
}

/** Centred element: base offset (centre anchored), move offset that eases to zero, optional extra transform. */
function placeCentered(ctx: Ctx, el: HTMLElement, l: Layer, m: Vals, tail: string, op: number): void {
  const inV = inOf(m, l.id);
  const dx = l.move ? l.move.dx * (1 - inV) : 0;
  const dy = l.move ? l.move.dy * (1 - inV) : 0;
  ctx.w.style(el, 'transform', `translate(calc(-50% + ${r3(dx)}px), calc(-50% + ${r3(dy)}px)) ${tail}`.trim());
  ctx.w.style(el, 'opacity', r3(outOf(m, l.id) * op));
}

/** SVG root with its own opacity; the inner element takes the move offset. */
function svgPlace(ctx: Ctx, root: SVGSVGElement, inner: SVGElement | null, l: Layer, m: Vals, op: number): void {
  ctx.w.style(root, 'opacity', r3(outOf(m, l.id) * op));
  if (inner && l.move) {
    const inV = inOf(m, l.id);
    ctx.w.style(inner, 'transform', `translate(${r3(l.move.dx * (1 - inV))}px, ${r3(l.move.dy * (1 - inV))}px)`);
  }
}

function register(tl: Timeline, l: Layer): void {
  tl.tween(l.id, 'in', 0, 1, l.at, l.dur, l.ease);
  if (l.out !== undefined) tl.tween(l.id, 'out', 1, 0, l.out, 300, 'linear');
  tl.label(l.id, l.at);
  const box = boxOf(l);
  if (box) tl.setBox(l.id, box);
}

function boundsOf(pts: Pt[]): Box {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const p of pts) {
    x0 = Math.min(x0, p.x);
    y0 = Math.min(y0, p.y);
    x1 = Math.max(x1, p.x);
    y1 = Math.max(y1, p.y);
  }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/** Estimated box for a layer, used by the director and swarm to ask where things are. */
function boxOf(l: Layer): Box | null {
  switch (l.kind) {
    case 'text': {
      const w = Array.from(l.text).length * l.size * 0.6;
      const h = l.size * 1.25;
      return { x: l.x - w / 2, y: l.y - h / 2, w, h };
    }
    case 'counter': {
      const w = (l.prefix.length + 6 + l.suffix.length) * l.size * 0.6;
      const h = l.size * 1.2;
      return { x: l.x - w / 2, y: l.y - h / 2, w, h };
    }
    case 'shape':
    case 'bar':
    case 'wipe':
      return { x: l.x - l.w / 2, y: l.y - l.h / 2, w: l.w, h: l.h };
    case 'ring': {
      const d = 2 * (l.r + l.width / 2);
      return { x: l.x - d / 2, y: l.y - d / 2, w: d, h: d };
    }
    case 'glow':
      return { x: l.x - l.r, y: l.y - l.r, w: 2 * l.r, h: 2 * l.r };
    case 'arrow':
      return { x: Math.min(l.x, l.x2), y: Math.min(l.y, l.y2), w: Math.abs(l.x2 - l.x), h: Math.abs(l.y2 - l.y) };
    case 'draw':
      return boundsOf(flattenPath(l.d));
    case 'morph':
      return boundsOf([...flattenPath(l.from), ...flattenPath(l.to)]);
    default:
      return null;
  }
}

function buildText(l: TextLayer, ctx: Ctx): Renderer {
  const root = div(
    `position:absolute;left:${l.x}px;top:${l.y}px;white-space:pre;line-height:1.25;font-family:${FONT};` +
      `font-size:${l.size}px;font-weight:${l.weight};color:${l.color};direction:${l.rtl ? 'rtl' : 'ltr'};text-align:center`,
  );
  ctx.stage.appendChild(root);

  if (l.reveal === 'typewriter') {
    const chars = Array.from(l.text);
    const n = chars.length;
    ctx.tl.tween(l.id, 'chars', 0, n, l.at, l.dur, 'linear');
    const span = document.createElement('span');
    root.appendChild(span);
    return (_local, m) => {
      placeCentered(ctx, root, l, m, '', 1);
      const shown = Math.round(val(m, `${l.id}.chars`, 0));
      ctx.w.text(span, chars.slice(0, Math.max(0, shown)).join(''));
    };
  }

  const anim: Array<{ el: HTMLElement; key: string; hl: HTMLElement | null }> = [];
  let k = 0;
  for (const p of splitParts(l.text, l.reveal)) {
    const span = document.createElement('span');
    span.textContent = p.text;
    if (p.animate) {
      const idx = k;
      k += 1;
      const key = `${l.id}#${idx}`;
      span.style.display = 'inline-block';
      span.style.position = 'relative';
      span.style.isolation = 'isolate';
      ctx.tl.tween(key, 'in', 0, 1, l.at + idx * l.stagger, l.dur, l.ease);
      let hl: HTMLElement | null = null;
      if (l.reveal === 'highlight') {
        hl = div(
          `position:absolute;left:-0.12em;right:-0.12em;top:0.05em;bottom:0.05em;z-index:-1;` +
            `border-radius:0.2em;opacity:0.28;background:${l.color};transform-origin:${l.rtl ? '100% 50%' : '0 50%'};transform:scaleX(0)`,
        );
        span.appendChild(hl);
      }
      anim.push({ el: span, key, hl });
    } else {
      span.style.whiteSpace = 'pre';
    }
    root.appendChild(span);
  }

  return (_local, m) => {
    placeCentered(ctx, root, l, m, '', 1);
    for (const a of anim) {
      const p = clamp01(val(m, `${a.key}.in`, 0));
      if (l.reveal === 'highlight') {
        if (a.hl) ctx.w.style(a.hl, 'transform', `scaleX(${r3(p)})`);
      } else if (l.reveal === 'slide') {
        const dx = (l.rtl ? 40 : -40) * (1 - p);
        ctx.w.style(a.el, 'transform', `translate(${r3(dx)}px, 0)`);
        ctx.w.style(a.el, 'opacity', r3(p));
      } else if (l.reveal === 'scale') {
        ctx.w.style(a.el, 'transform', `scale(${r3(0.4 + 0.6 * p)})`);
        ctx.w.style(a.el, 'opacity', r3(p));
      } else if (l.reveal === 'blur') {
        ctx.w.style(a.el, 'filter', `blur(${r3((1 - p) * 12)}px)`);
        ctx.w.style(a.el, 'opacity', r3(p));
      } else {
        ctx.w.style(a.el, 'opacity', r3(p));
      }
    }
  };
}

function buildShape(l: ShapeLayer, ctx: Ctx): Renderer {
  const radius = l.shape === 'circle' ? '50%' : l.shape === 'pill' ? `${Math.min(l.w, l.h) / 2}px` : '14px';
  const el = div(
    `position:absolute;left:${l.x}px;top:${l.y}px;width:${l.w}px;height:${l.h}px;box-sizing:border-box;` +
      `pointer-events:none;border-radius:${radius};` +
      (l.filled ? `background:${l.color};` : `border:4px solid ${l.color};`),
  );
  ctx.stage.appendChild(el);
  return (_local, m) => {
    const p = inOf(m, l.id);
    placeCentered(ctx, el, l, m, `scale(${r3(0.7 + 0.3 * p)})`, p);
  };
}

function buildDraw(l: DrawLayer, ctx: Ctx): Renderer {
  const svg = svgRoot(ctx.W, ctx.H);
  const path = svgEl('path', {
    d: l.d, fill: 'none', stroke: l.color, 'stroke-width': String(l.width),
    'stroke-linecap': 'round', 'stroke-linejoin': 'round', pathLength: '1', 'stroke-dasharray': '1 1',
  });
  svg.appendChild(path);
  ctx.stage.appendChild(svg);
  ctx.tl.tween(l.id, 'draw', 0, 1, l.at, l.dur, l.ease);
  return (_local, m) => {
    ctx.w.style(path, 'stroke-dashoffset', r3(1 - clamp01(val(m, `${l.id}.draw`, 0))));
    svgPlace(ctx, svg, path, l, m, 1);
  };
}

function buildArrow(l: ArrowLayer, ctx: Ctx): Renderer {
  const svg = svgRoot(ctx.W, ctx.H);
  const ang = Math.atan2(l.y2 - l.y, l.x2 - l.x);
  const len = Math.hypot(l.x2 - l.x, l.y2 - l.y);
  const head = Math.min(28, len * 0.35);
  const wing = (a: number): string =>
    `${r3(l.x2 - head * Math.cos(ang + a))} ${r3(l.y2 - head * Math.sin(ang + a))}`;
  const line = svgEl('line', {
    x1: String(l.x), y1: String(l.y), x2: String(l.x2), y2: String(l.y2), stroke: l.color,
    'stroke-width': String(l.width), 'stroke-linecap': 'round', pathLength: '1', 'stroke-dasharray': '1 1',
  });
  const tip = svgEl('path', {
    d: `M ${wing(-0.45)} L ${l.x2} ${l.y2} L ${wing(0.45)}`, fill: 'none', stroke: l.color,
    'stroke-width': String(l.width), 'stroke-linecap': 'round', 'stroke-linejoin': 'round',
    pathLength: '1', 'stroke-dasharray': '1 1',
  });
  svg.append(line, tip);
  let label: SVGElement | null = null;
  if (l.label) {
    label = svgEl('text', {
      x: r3((l.x + l.x2) / 2), y: r3((l.y + l.y2) / 2 - 18), 'text-anchor': 'middle', fill: l.color,
      'font-family': FONT, 'font-size': '34', 'font-weight': '700',
    });
    label.textContent = l.label;
    svg.appendChild(label);
  }
  ctx.stage.appendChild(svg);
  ctx.tl.tween(l.id, 'draw', 0, 1, l.at, l.dur, l.ease);
  return (_local, m) => {
    const d = clamp01(val(m, `${l.id}.draw`, 0));
    ctx.w.style(line, 'stroke-dashoffset', r3(1 - clamp01(d / 0.8)));
    ctx.w.style(tip, 'stroke-dashoffset', r3(1 - clamp01((d - 0.8) / 0.2)));
    if (label) ctx.w.style(label, 'opacity', r3(clamp01((d - 0.6) / 0.4)));
    svgPlace(ctx, svg, null, l, m, 1);
  };
}

function buildMorph(l: MorphLayer, ctx: Ctx): Renderer {
  const N = 64;
  const A = resample(flattenPath(l.from), N);
  const B = resample(flattenPath(l.to), N);
  const svg = svgRoot(ctx.W, ctx.H);
  const path = svgEl('path', {
    stroke: l.color, 'stroke-width': String(l.width), 'stroke-linecap': 'round', 'stroke-linejoin': 'round',
    fill: l.filled ? l.color : 'none', 'fill-opacity': l.filled ? '0.25' : '0',
  });
  svg.appendChild(path);
  ctx.stage.appendChild(svg);
  ctx.tl.tween(l.id, 'm', 0, 1, l.at, l.dur, l.ease);
  return (_local, m) => {
    const mm = clamp01(val(m, `${l.id}.m`, 0));
    ctx.w.attr(path, 'd', pointsToPath(morphPoints(A, B, mm), l.filled));
    svgPlace(ctx, svg, path, l, m, inOf(m, l.id));
  };
}

function buildCounter(l: CounterLayer, ctx: Ctx): Renderer {
  const el = div(
    `position:absolute;left:${l.x}px;top:${l.y}px;white-space:pre;font-size:${l.size}px;font-weight:800;` +
      `color:${l.color};font-variant-numeric:tabular-nums;font-family:${FONT};direction:ltr`,
  );
  ctx.stage.appendChild(el);
  ctx.tl.tween(l.id, 'value', l.from, l.to, l.at, l.dur, l.ease);
  const opts = { minimumFractionDigits: l.decimals, maximumFractionDigits: l.decimals };
  return (_local, m) => {
    const p = inOf(m, l.id);
    placeCentered(ctx, el, l, m, '', p);
    const v = val(m, `${l.id}.value`, l.from);
    ctx.w.text(el, `${l.prefix}${v.toLocaleString('en-US', opts)}${l.suffix}`);
  };
}

function buildRing(l: RingLayer, ctx: Ctx): Renderer {
  const svg = svgRoot(ctx.W, ctx.H);
  const common = { cx: String(l.x), cy: String(l.y), r: String(l.r), fill: 'none' };
  const bg = svgEl('circle', { ...common, stroke: l.color, 'stroke-opacity': '0.15', 'stroke-width': String(l.width) });
  const fg = svgEl('circle', {
    ...common, stroke: l.color, 'stroke-width': String(l.width), 'stroke-linecap': 'round',
    pathLength: '1', 'stroke-dasharray': '1 1', transform: `rotate(-90 ${l.x} ${l.y})`,
  });
  svg.append(bg, fg);
  ctx.stage.appendChild(svg);
  ctx.tl.tween(l.id, 'value', l.from, l.value, l.at, l.dur, l.ease);
  return (_local, m) => {
    const v = clamp01(val(m, `${l.id}.value`, l.from));
    ctx.w.style(fg, 'stroke-dashoffset', r3(1 - v));
    svgPlace(ctx, svg, null, l, m, inOf(m, l.id));
  };
}

function buildBar(l: BarLayer, ctx: Ctx): Renderer {
  const el = div(
    `position:absolute;left:${l.x}px;top:${l.y}px;width:${l.w}px;height:${l.h}px;border-radius:${l.h / 2}px;` +
      `background:#e2e8f0;overflow:hidden;pointer-events:none`,
  );
  const fill = div(
    `position:absolute;left:0;top:0;width:100%;height:100%;background:${l.color};transform-origin:0 50%;transform:scaleX(0)`,
  );
  el.appendChild(fill);
  ctx.stage.appendChild(el);
  ctx.tl.tween(l.id, 'value', l.from, l.value, l.at, l.dur, l.ease);
  return (_local, m) => {
    const v = clamp01(val(m, `${l.id}.value`, l.from));
    ctx.w.style(fill, 'transform', `scaleX(${r3(v)})`);
    placeCentered(ctx, el, l, m, '', inOf(m, l.id));
  };
}

function buildGlow(l: GlowLayer, ctx: Ctx): Renderer {
  const el = div(
    `position:absolute;left:${l.x}px;top:${l.y}px;width:${2 * l.r}px;height:${2 * l.r}px;border-radius:50%;` +
      `pointer-events:none;background:radial-gradient(circle, ${l.color} 0%, transparent 70%)`,
  );
  ctx.stage.appendChild(el);
  ctx.tl.tween(l.id, 'p', 0, 1, l.at, l.dur, 'linear');
  return (_local, m) => {
    const p = clamp01(val(m, `${l.id}.p`, 0));
    const pulse = 0.25 + 0.75 * (0.5 - 0.5 * Math.cos(2 * Math.PI * l.pulses * p));
    placeCentered(ctx, el, l, m, '', inOf(m, l.id) * pulse);
  };
}

function buildWipe(l: WipeLayer, ctx: Ctx): Renderer {
  const el = div(
    `position:absolute;left:${l.x}px;top:${l.y}px;width:${l.w}px;height:${l.h}px;background:${l.color};` +
      `transform-origin:100% 50%;pointer-events:none`,
  );
  ctx.stage.appendChild(el);
  return (_local, m) => {
    placeCentered(ctx, el, l, m, `scaleX(${r3(1 - inOf(m, l.id))})`, 1);
  };
}

interface Particle { ang: number; v: number; life: number; delay: number; size: number; u0: number; color: string }

function seedParticles(l: ParticleLayer): Particle[] {
  const rnd = mulberry32(l.seed);
  const spread = (Math.min(360, l.spread) * Math.PI) / 180;
  return Array.from({ length: l.count }, (_, i) => {
    const a = rnd();
    const b = rnd();
    const c = rnd();
    const d = rnd();
    const e = rnd();
    return {
      ang: -Math.PI / 2 + (a - 0.5) * spread,
      v: 140 + b * 260,
      life: l.dur * (0.55 + 0.45 * c),
      delay: l.dur * 0.08 * d,
      size: l.size * (0.6 + 0.8 * e),
      u0: rnd(),
      color: l.palette[i % l.palette.length] ?? l.color,
    };
  });
}

function buildParticles(l: ParticleLayer, ctx: Ctx): Renderer {
  const parts = seedParticles(l);
  const path = l.mode === 'flow' ? flattenPath(l.d) : [];
  const cum = cumulativeLengths(path);
  const total = cum[cum.length - 1] ?? 0;
  return (local, _m) => {
    const c = ctx.canvas;
    if (!c) return;
    const lt = local - l.at;
    if (lt < 0 || lt > l.dur) return;
    const n = Math.max(1, Math.round(parts.length * ctx.quality().particles));
    for (let i = 0; i < n; i += 1) {
      const p = parts[i];
      if (!p) continue;
      let x: number;
      let y: number;
      let a: number;
      let size = p.size;
      if (l.mode === 'flow') {
        const u = (((p.u0 + (lt / 1000) * l.speed) % 1) + 1) % 1;
        const pt = pointAt(path, cum, total, u);
        x = pt.x;
        y = pt.y;
        a = clamp01(Math.min(lt / 250, (l.dur - lt) / 250));
      } else {
        const lt2 = lt - p.delay;
        if (lt2 < 0 || lt2 > p.life) continue;
        const s = lt2 / 1000;
        x = l.x + Math.cos(p.ang) * p.v * s;
        y = l.y + Math.sin(p.ang) * p.v * s + 0.5 * l.gravity * s * s;
        a = 1 - lt2 / p.life;
        size = p.size * (1 - 0.5 * (lt2 / p.life));
      }
      c.globalAlpha = a;
      c.fillStyle = p.color;
      c.beginPath();
      c.arc(x, y, Math.max(0.5, size), 0, Math.PI * 2);
      c.fill();
    }
    c.globalAlpha = 1;
  };
}

/** A light band that crosses a node once (highlight sweep). A separate element, moved with transform only. */
function makeSweepBar(node: HTMLElement, root: HTMLElement, ctx: Ctx): HTMLElement {
  const r = node.getBoundingClientRect();
  const base = root.getBoundingClientRect();
  const bar = document.createElement('div');
  bar.setAttribute('data-mograph-sweep', '');
  bar.setAttribute('aria-hidden', 'true');
  bar.style.cssText =
    'position:absolute;pointer-events:none;border-radius:12px;opacity:0;will-change:transform,opacity;' +
    `left:${r3(r.left - base.left)}px;top:${r3(r.top - base.top)}px;width:${r3(r.width)}px;height:${r3(r.height)}px;` +
    'background:linear-gradient(100deg,rgba(250,204,21,0) 35%,rgba(250,204,21,0.55) 50%,rgba(250,204,21,0) 65%);' +
    'transform:translateX(-100%);';
  root.appendChild(bar);
  ctx.sweeps.push(bar);
  return bar;
}

function buildOverlay(l: OverlayLayer, ctx: Ctx): Renderer | null {
  const root = ctx.overlayRoot;
  if (!root) return null;
  const safe = l.target.replace(/[^\w-]/g, '');
  // Draw-on uses the path of a board edge (an arrow). Every other effect uses the node itself.
  const edgePath = l.effect === 'draw'
    ? root.querySelector<SVGPathElement>(`.react-flow__edge[data-id="${safe}"] path, [data-testid="rf__edge-${safe}"] path`)
    : null;
  const drawLen = edgePath && typeof edgePath.getTotalLength === 'function' ? Math.max(1, edgePath.getTotalLength()) : 0;
  const node = (drawLen > 0
    ? edgePath
    : root.querySelector<HTMLElement>(`.react-flow__node[data-id="${safe}"]`)) as unknown as HTMLElement | null;
  if (!node) return null;
  const effect = l.effect === 'draw' && drawLen === 0 ? 'pop' : l.effect;
  const bar = effect === 'sweep' ? makeSweepBar(node, root, ctx) : null;
  ctx.touched.push(node);
  ctx.tl.tween(l.id, 'p', 0, 1, l.at, l.dur, 'linear');
  return (_local, m) => {
    const p = clamp01(val(m, `${l.id}.p`, 0));
    if (bar) {
      ctx.w.style(bar, 'transform', `translateX(${r3(-100 + 200 * p)}%)`);
      ctx.w.style(bar, 'opacity', r3(Math.sin(Math.PI * p)));
      return;
    }
    if (drawLen > 0) {
      ctx.w.style(node, 'stroke-dasharray', `${r3(drawLen)}`);
      ctx.w.style(node, 'stroke-dashoffset', p >= 1 ? '' : `${r3(drawLen * (1 - p))}`);
      return;
    }
    let scale = 1;
    let rot = 0;
    let op = 1;
    let clip = '';
    switch (effect) {
      case 'pulse': scale = 1 + 0.06 * Math.sin(Math.PI * p); break;
      case 'pop': scale = 1 + 0.14 * Math.sin(Math.PI * p); break;
      case 'shake': rot = 4 * Math.sin(p * Math.PI * 8) * (1 - p); break;
      case 'fade': op = 1 - 0.6 * Math.sin(Math.PI * p); break;
      case 'reveal': clip = p >= 1 ? '' : `inset(0 ${r3(100 * (1 - p))}% 0 0)`; break;
      default: break;
    }
    ctx.w.style(node, 'transform-origin', '50% 50%');
    ctx.w.style(node, 'scale', r3(scale));
    ctx.w.style(node, 'rotate', `${r3(rot)}deg`);
    ctx.w.style(node, 'opacity', op === 1 ? '' : r3(op));
    ctx.w.style(node, 'clip-path', clip);
  };
}

function build(l: Layer, ctx: Ctx): Renderer | null {
  switch (l.kind) {
    case 'text': return buildText(l, ctx);
    case 'shape': return buildShape(l, ctx);
    case 'draw': return buildDraw(l, ctx);
    case 'arrow': return buildArrow(l, ctx);
    case 'morph': return buildMorph(l, ctx);
    case 'counter': return buildCounter(l, ctx);
    case 'ring': return buildRing(l, ctx);
    case 'bar': return buildBar(l, ctx);
    case 'particles': return buildParticles(l, ctx);
    case 'glow': return buildGlow(l, ctx);
    case 'wipe': return buildWipe(l, ctx);
    case 'overlay': return buildOverlay(l, ctx);
  }
}

/** Mount a motion spec into a host element (or onto board nodes, for overlay specs). */
export function mountScene(host: HTMLElement, spec: MotionSpec, opts: MountOptions = {}): SceneHandle {
  const W = spec.w;
  const H = spec.h;
  const overlay = !!opts.overlay;
  const reduced = !!opts.reducedMotion;
  const tl = new Timeline({ duration: spec.duration, loop: spec.loop, speed: spec.speed });
  const scaler = new QualityScaler();
  const writer = new Writer();

  const stage = document.createElement('div');
  stage.style.cssText =
    `position:absolute;left:0;top:0;width:${W}px;height:${H}px;transform-origin:0 0;overflow:hidden;` +
    `pointer-events:none;background:${spec.bg || 'transparent'}`;

  const hasParticles = spec.layers.some((l) => l.kind === 'particles');
  let canvas: HTMLCanvasElement | null = null;
  let c2d: CanvasRenderingContext2D | null = null;
  if (hasParticles && !overlay) {
    canvas = document.createElement('canvas');
    canvas.style.cssText = `position:absolute;left:0;top:0;width:${W}px;height:${H}px;pointer-events:none`;
    c2d = canvas.getContext('2d');
  }

  const ctx: Ctx = {
    tl, w: writer, stage, W, H, canvas: c2d,
    overlayRoot: overlay ? (opts.overlayRoot ?? null) : null,
    quality: () => scaler.current(),
    touched: [],
    sweeps: [],
  };
  const renderers: Renderer[] = [];
  for (const l of spec.layers) {
    register(tl, l);
    const r = build(l, ctx);
    if (r) renderers.push(r);
  }
  if (canvas) stage.insertBefore(canvas, stage.firstChild);

  const dpr = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
  const sizeCanvas = (): void => {
    if (!canvas) return;
    const q = scaler.current();
    const bw = Math.max(1, Math.round(W * dpr * q.dpr));
    const bh = Math.max(1, Math.round(H * dpr * q.dpr));
    if (canvas.width !== bw) canvas.width = bw;
    if (canvas.height !== bh) canvas.height = bh;
  };

  const localOf = (): number => tl.localTime(tl.time);

  const render = (local: number): void => {
    const m = tl.sample(local);
    if (c2d && canvas) {
      sizeCanvas();
      c2d.setTransform(1, 0, 0, 1, 0, 0);
      c2d.clearRect(0, 0, canvas.width, canvas.height);
      c2d.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
    }
    for (const r of renderers) r(local, m);
  };

  let raf = 0;
  let last = 0;
  const frame = (now: number): void => {
    raf = 0;
    const t0 = performance.now();
    const dt = last ? now - last : 16;
    last = now;
    const moving = tl.tick(dt);
    render(localOf());
    scaler.observe(performance.now() - t0);
    if (moving) raf = requestAnimationFrame(frame);
    else last = 0;
  };
  const start = (): void => {
    if (raf) return;
    last = 0;
    raf = requestAnimationFrame(frame);
  };
  const finish = (): void => {
    tl.seek(spec.duration);
    render(localOf());
  };
  const play = (): void => {
    if (reduced) {
      finish();
      return;
    }
    tl.play();
    start();
  };
  const restart = (): void => {
    if (reduced) {
      finish();
      return;
    }
    tl.restart();
    start();
  };

  let resumeOnShow = false;
  const onVisibility = (): void => {
    if (document.hidden) {
      if (tl.isPlaying()) {
        resumeOnShow = true;
        tl.pause();
      }
    } else if (resumeOnShow) {
      resumeOnShow = false;
      tl.play();
      start();
    }
  };
  document.addEventListener('visibilitychange', onVisibility);

  const fit = (): void => {
    const hw = host.clientWidth;
    const hh = host.clientHeight;
    if (!hw || !hh) return;
    const s = Math.min(hw / W, hh / H);
    stage.style.transform = `translate(${r3((hw - W * s) / 2)}px, ${r3((hh - H * s) / 2)}px) scale(${r3(s)})`;
  };
  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => fit()) : null;
  ro?.observe(host);

  if (!overlay) host.appendChild(stage);
  fit();
  if (reduced) {
    finish();
  } else {
    render(localOf());
    if (opts.autoplay !== false) play();
  }

  let destroyed = false;
  return {
    timeline: tl,
    play,
    pause: () => tl.pause(),
    seek: (ms: number) => {
      tl.seek(ms);
      render(localOf());
    },
    restart,
    setSpeed: (s: number) => tl.setSpeed(s),
    onBeat: (cb) => tl.onBeat(cb),
    onEnd: (cb) => tl.onEnd(cb),
    quality: () => scaler.current(),
    destroy: () => {
      if (destroyed) return;
      destroyed = true;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      tl.pause();
      ro?.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      for (const n of ctx.touched) {
        n.style.removeProperty('scale');
        n.style.removeProperty('rotate');
        n.style.removeProperty('opacity');
        n.style.removeProperty('transform-origin');
        n.style.removeProperty('clip-path');
        n.style.removeProperty('stroke-dasharray');
        n.style.removeProperty('stroke-dashoffset');
      }
      for (const b of ctx.sweeps) b.remove();
      stage.remove();
    },
  };
}
