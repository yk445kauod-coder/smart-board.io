/**
 * Motion spec: the one shape every animated element uses, whether it comes from
 * a preset, a model's raw spec, or the animate action. normalizeSpec is lenient:
 * it accepts numeric strings and common alias keys, clamps every number to a
 * safe range, drops unknown or broken layers with a warning, and never throws.
 */

import type { EaseSpec } from './easing';
import { MAX_PATH_CHARS, flattenPath } from './paths';
import { isRtlText, unitCount } from './text';
import type { LoopMode } from './timeline';

export const LIMITS = {
  layers: 24,
  duration: 20000,
  minDuration: 300,
  minStageW: 320,
  maxStageW: 1920,
  minStageH: 180,
  maxStageH: 1080,
  defaultW: 1280,
  defaultH: 720,
  text: 200,
  particles: 160,
  morphSamples: 96,
  targets: 8,
  minSpeed: 0.1,
  maxSpeed: 4,
} as const;

export const REVEALS = ['slide', 'scale', 'blur', 'typewriter', 'highlight', 'fade'] as const;
export type Reveal = (typeof REVEALS)[number];
const SHAPES = ['rect', 'circle', 'pill'] as const;
const OVERLAY_EFFECTS = ['pulse', 'pop', 'shake', 'fade', 'reveal', 'draw', 'sweep'] as const;

interface Base {
  id: string;
  at: number;
  dur: number;
  ease: EaseSpec;
  x: number;
  y: number;
  color: string;
  move?: { dx: number; dy: number };
  out?: number;
}
export interface TextLayer extends Base { kind: 'text'; text: string; size: number; reveal: Reveal; stagger: number; weight: number; rtl: boolean }
export interface ShapeLayer extends Base { kind: 'shape'; shape: (typeof SHAPES)[number]; w: number; h: number; filled: boolean }
export interface DrawLayer extends Base { kind: 'draw'; d: string; width: number }
export interface ArrowLayer extends Base { kind: 'arrow'; x2: number; y2: number; width: number; label: string }
export interface MorphLayer extends Base { kind: 'morph'; from: string; to: string; width: number; filled: boolean }
export interface CounterLayer extends Base { kind: 'counter'; from: number; to: number; decimals: number; prefix: string; suffix: string; size: number }
export interface RingLayer extends Base { kind: 'ring'; r: number; from: number; value: number; width: number }
export interface BarLayer extends Base { kind: 'bar'; w: number; h: number; from: number; value: number }
export interface ParticleLayer extends Base { kind: 'particles'; mode: 'burst' | 'flow'; count: number; size: number; d: string; speed: number; spread: number; gravity: number; seed: number; palette: string[] }
export interface GlowLayer extends Base { kind: 'glow'; r: number; pulses: number }
export interface WipeLayer extends Base { kind: 'wipe'; w: number; h: number }
export interface OverlayLayer extends Base { kind: 'overlay'; target: string; effect: (typeof OVERLAY_EFFECTS)[number] }

export type Layer =
  | TextLayer | ShapeLayer | DrawLayer | ArrowLayer | MorphLayer | CounterLayer
  | RingLayer | BarLayer | ParticleLayer | GlowLayer | WipeLayer | OverlayLayer;

export interface MotionSpec {
  w: number;
  h: number;
  bg: string;
  loop: LoopMode;
  speed: number;
  duration: number;
  title: string;
  layers: Layer[];
}

export interface NormalizeResult { spec: MotionSpec; warnings: string[] }

type Obj = Record<string, unknown>;

const asObj = (v: unknown): Obj | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : null);
const pick = (o: Obj, keys: string[]): unknown => {
  for (const k of keys) {
    const v = o[k];
    if (v !== undefined && v !== null && v !== '') return v;
  }
  return undefined;
};
const toNum = (v: unknown): number | undefined => {
  const n = typeof v === 'string' ? Number(v.trim()) : v;
  return typeof n === 'number' && Number.isFinite(n) ? n : undefined;
};
const numIn = (v: unknown, def: number, lo: number, hi: number): number => {
  const n = toNum(v);
  return n === undefined ? def : Math.min(hi, Math.max(lo, n));
};
const frac = (v: unknown, def: number): number => {
  const n = toNum(v);
  if (n === undefined) return def;
  return Math.min(1, Math.max(0, n > 1 ? n / 100 : n));
};
const textOf = (v: unknown, max: number): string => {
  if (typeof v === 'string') return v.trim().slice(0, max);
  if (typeof v === 'number' && Number.isFinite(v)) return String(v).slice(0, max);
  return '';
};
const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;
const colorOf = (v: unknown, def: string): string => (typeof v === 'string' && HEX.test(v.trim()) ? v.trim() : def);
const enumOf = <T extends string>(v: unknown, list: readonly T[], def: T): T =>
  typeof v === 'string' && (list as readonly string[]).includes(v) ? (v as T) : def;

function hashId(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) % 100000;
}

const DEFAULT_DUR: Record<string, number> = {
  text: 700, shape: 500, draw: 900, arrow: 800, morph: 1000, counter: 1200, ring: 1200,
  bar: 900, particles: 1600, glow: 1400, wipe: 600, overlay: 600,
};
const DEFAULT_COLOR: Record<string, string> = {
  text: '#111827', shape: '#2563eb', draw: '#2563eb', arrow: '#334155', morph: '#2563eb', counter: '#111827',
  ring: '#2563eb', bar: '#2563eb', particles: '#f59e0b', glow: '#60a5fa', wipe: '#e2e8f0', overlay: '#2563eb',
};
const KIND_ALIAS: Record<string, string> = {
  text: 'text', title: 'text', label: 'text',
  shape: 'shape', rect: 'shape', circle: 'shape', pill: 'shape', box: 'shape',
  draw: 'draw', path: 'draw', underline: 'draw', check: 'draw', stroke: 'draw',
  arrow: 'arrow', morph: 'morph',
  counter: 'counter', number: 'counter',
  ring: 'ring', progressring: 'ring',
  bar: 'bar', progressbar: 'bar',
  particles: 'particles', emitter: 'particles', confetti: 'particles',
  glow: 'glow', pulse: 'glow',
  wipe: 'wipe', mask: 'wipe',
  overlay: 'overlay',
};
export const DEFAULT_PALETTE = ['#f59e0b', '#10b981', '#3b82f6', '#ef4444', '#a855f7'];

function parseLayer(raw: Obj, idx: number, W: number, H: number, warnings: string[]): Layer | null {
  const rawKind = textOf(pick(raw, ['kind', 'type']), 24).toLowerCase();
  const kind = KIND_ALIAS[rawKind];
  if (!kind) {
    warnings.push(`layer ${idx + 1}: unknown kind skipped`);
    return null;
  }
  const at = numIn(pick(raw, ['at', 'start', 'startMs', 'delay', 'time']), 0, 0, LIMITS.duration);
  const dur = numIn(pick(raw, ['dur', 'duration', 'durationMs', 'length']), DEFAULT_DUR[kind] ?? 800, 1, LIMITS.duration);
  const easeRaw = pick(raw, ['ease', 'easing']);
  const ease = (typeof easeRaw === 'string' || Array.isArray(easeRaw) || asObj(easeRaw) !== null ? easeRaw : 'outCubic') as EaseSpec;
  const mv = asObj(raw.move);
  const outV = toNum(pick(raw, ['out', 'hideAt', 'exitAt']));
  const extra: { move?: { dx: number; dy: number }; out?: number } = {};
  if (mv) extra.move = { dx: numIn(mv.dx, 0, -W, W), dy: numIn(mv.dy, 0, -H, H) };
  if (outV !== undefined && outV > at) extra.out = Math.min(LIMITS.duration, outV);
  const b = {
    id: textOf(raw.id, 40) || `${kind}${idx + 1}`,
    at,
    dur,
    ease,
    x: numIn(raw.x, W / 2, -W, 2 * W),
    y: numIn(raw.y, H / 2, -H, 2 * H),
    color: colorOf(pick(raw, ['color', 'colour', 'fill']), DEFAULT_COLOR[kind] ?? '#1f2937'),
    ...extra,
  };
  switch (kind) {
    case 'text': {
      const text = textOf(pick(raw, ['text', 'label', 'content', 'title', 'value']), LIMITS.text);
      if (!text) break;
      const reveal = enumOf(pick(raw, ['reveal', 'effect', 'animation']), REVEALS, 'slide');
      return {
        ...b, kind: 'text', text, reveal,
        size: numIn(pick(raw, ['size', 'fontSize']), 48, 12, 240),
        stagger: numIn(raw.stagger, reveal === 'highlight' ? 120 : 60, 0, 400),
        weight: numIn(raw.weight, 700, 100, 900),
        rtl: isRtlText(text),
      };
    }
    case 'shape': {
      const shape = enumOf(rawKind === 'circle' || rawKind === 'pill' ? rawKind : raw.shape, SHAPES, 'rect');
      return {
        ...b, kind: 'shape', shape,
        w: numIn(pick(raw, ['w', 'width']), 240, 4, W),
        h: numIn(pick(raw, ['h', 'height']), 120, 4, H),
        filled: raw.filled !== false,
      };
    }
    case 'draw': {
      const d = textOf(raw.d ?? raw.path, MAX_PATH_CHARS);
      if (flattenPath(d).length < 2) break;
      return { ...b, kind: 'draw', d, width: numIn(pick(raw, ['width', 'stroke', 'strokeWidth']), 8, 1, 40) };
    }
    case 'arrow': {
      const to = asObj(raw.to);
      const x2 = numIn(pick(raw, ['x2', 'toX']) ?? to?.x, b.x + 200, -W, 2 * W);
      const y2 = numIn(pick(raw, ['y2', 'toY']) ?? to?.y, b.y, -H, 2 * H);
      if (x2 === b.x && y2 === b.y) break;
      return { ...b, kind: 'arrow', x2, y2, width: numIn(raw.width, 6, 1, 30), label: textOf(raw.label, 40) };
    }
    case 'morph': {
      const from = textOf(raw.from, MAX_PATH_CHARS);
      const to = textOf(raw.to, MAX_PATH_CHARS);
      if (flattenPath(from).length < 2 || flattenPath(to).length < 2) break;
      return { ...b, kind: 'morph', from, to, width: numIn(raw.width, 6, 1, 30), filled: raw.filled === true };
    }
    case 'counter':
      return {
        ...b, kind: 'counter',
        from: numIn(raw.from, 0, -1e9, 1e9),
        to: numIn(pick(raw, ['to', 'value', 'target']), 100, -1e9, 1e9),
        decimals: Math.round(numIn(raw.decimals, 0, 0, 3)),
        prefix: textOf(raw.prefix, 8),
        suffix: textOf(raw.suffix, 8),
        size: numIn(pick(raw, ['size', 'fontSize']), 120, 16, 360),
      };
    case 'ring':
      return {
        ...b, kind: 'ring',
        r: numIn(pick(raw, ['r', 'radius']), 90, 8, 400),
        from: frac(raw.from, 0),
        value: frac(pick(raw, ['value', 'to', 'percent', 'progress']), 1),
        width: numIn(raw.strokeWidth ?? raw.thickness, 14, 2, 60),
      };
    case 'bar':
      return {
        ...b, kind: 'bar',
        w: numIn(pick(raw, ['w', 'width']), 480, 8, W),
        h: numIn(pick(raw, ['h', 'height']), 28, 4, 200),
        from: frac(raw.from, 0),
        value: frac(pick(raw, ['value', 'to', 'percent', 'progress']), 1),
      };
    case 'particles': {
      const confetti = rawKind === 'confetti';
      let mode: 'burst' | 'flow' = raw.mode === 'flow' ? 'flow' : 'burst';
      const d = textOf(pick(raw, ['d', 'path']), MAX_PATH_CHARS);
      if (mode === 'flow' && flattenPath(d).length < 2) {
        mode = 'burst';
        warnings.push(`layer ${idx + 1}: flow needs a path, using burst`);
      }
      const palette = Array.isArray(raw.colors)
        ? raw.colors.filter((c): c is string => typeof c === 'string' && HEX.test(c.trim())).map((c) => c.trim()).slice(0, 6)
        : [];
      return {
        ...b, kind: 'particles', mode, d,
        count: numIn(raw.count, confetti ? 60 : 40, 1, LIMITS.particles),
        size: numIn(raw.size, 6, 1, 30),
        speed: numIn(raw.speed, 0.25, 0.01, 2),
        spread: numIn(raw.spread, 300, 20, 900),
        gravity: numIn(raw.gravity, confetti ? 420 : 320, -800, 1200),
        seed: hashId(b.id),
        palette: palette.length ? palette : confetti ? [...DEFAULT_PALETTE] : [b.color],
      };
    }
    case 'glow':
      return { ...b, kind: 'glow', r: numIn(pick(raw, ['r', 'radius']), 160, 20, 600), pulses: numIn(raw.pulses, 2, 1, 6) };
    case 'wipe':
      return {
        ...b, kind: 'wipe',
        w: numIn(pick(raw, ['w', 'width']), 400, 4, W),
        h: numIn(pick(raw, ['h', 'height']), 200, 4, H),
      };
    case 'overlay': {
      const target = textOf(raw.target ?? raw.targetId ?? (Array.isArray(raw.ids) ? raw.ids[0] : undefined), 40);
      if (!target) break;
      return { ...b, kind: 'overlay', target, effect: enumOf(raw.effect, OVERLAY_EFFECTS, 'pulse') };
    }
    default:
      break;
  }
  warnings.push(`layer ${idx + 1}: missing or broken content skipped`);
  return null;
}

/** Lenient read of any motion spec. Returns null only when nothing usable is left. */
export function normalizeSpec(raw: unknown): NormalizeResult | null {
  const root = Array.isArray(raw) ? { layers: raw } : asObj(raw);
  if (!root) return null;
  const warnings: string[] = [];
  const stage = asObj(root.stage) ?? root;
  const W = numIn(pick(stage, ['w', 'width']), LIMITS.defaultW, LIMITS.minStageW, LIMITS.maxStageW);
  const H = numIn(pick(stage, ['h', 'height']), LIMITS.defaultH, LIMITS.minStageH, LIMITS.maxStageH);
  const list: unknown[] = Array.isArray(root.layers) ? root.layers : [];
  const layers: Layer[] = [];
  const seen = new Set<string>();
  list.slice(0, 200).forEach((item, i) => {
    if (layers.length >= LIMITS.layers) {
      if (i === LIMITS.layers) warnings.push(`only ${LIMITS.layers} layers kept`);
      return;
    }
    const o = asObj(item);
    if (!o) {
      warnings.push(`layer ${i + 1}: not an object skipped`);
      return;
    }
    const layer = parseLayer(o, i, W, H, warnings);
    if (!layer) return;
    let id = layer.id;
    let n = 2;
    while (seen.has(id)) id = `${layer.id}-${n++}`;
    seen.add(id);
    layers.push({ ...layer, id } as Layer);
  });
  if (layers.length === 0) return null;
  let end = 0;
  for (const l of layers) {
    const stagger = l.kind === 'text' ? l.stagger * Math.max(0, unitCount(l.text, l.reveal) - 1) : 0;
    end = Math.max(end, l.at + l.dur + stagger, l.out !== undefined ? l.out + 300 : 0);
  }
  const given = toNum(pick(root, ['duration', 'durationMs', 'totalMs'])) ?? 0;
  const wanted = Math.max(given, end + 400);
  if (wanted > LIMITS.duration) warnings.push('timing shortened to fit the limit');
  const duration = Math.min(LIMITS.duration, Math.max(LIMITS.minDuration, wanted));
  const spec: MotionSpec = {
    w: W,
    h: H,
    bg: colorOf(pick(stage, ['bg', 'background']), ''),
    loop: enumOf(root.loop, ['none', 'loop', 'yoyo'] as const, 'none'),
    speed: numIn(root.speed, 1, LIMITS.minSpeed, LIMITS.maxSpeed),
    duration,
    title: textOf(root.title, 80),
    layers,
  };
  return { spec, warnings };
}
