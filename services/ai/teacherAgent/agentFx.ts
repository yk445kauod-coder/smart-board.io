/**
 * Effects layer for the AI Teacher. The agent does not draw on the board itself: it emits
 * small effect events on a tiny bus (spotlight, pulse ring, sweep, laser trail, labelled
 * pointer, draw-on, appear, disappear, shake on a wrong answer, check or cross stamp,
 * zoom callout, pen trail). The board subscribes and paints them with CSS transforms and
 * opacity only, so they stay cheap on a slow screen and never move the viewport.
 * Beats run one after another. With reduced motion every moving effect becomes a still one.
 * Parsing is tolerant: a bad beat or an unknown kind is dropped, the rest still plays.
 */
import type { Rect } from './layout';

export const FX_KINDS = [
  'spotlight', 'pulse', 'sweep', 'laserTrail', 'pointer', 'drawOn', 'appear', 'disappear',
  'shake', 'stamp', 'zoomCallout', 'penTrail',
] as const;
export type FxKind = (typeof FX_KINDS)[number];

/** Effects that move. They are replaced by still versions when the member prefers reduced motion. */
const MOTION_KINDS: ReadonlySet<FxKind> = new Set<FxKind>(['pulse', 'sweep', 'laserTrail', 'pointer', 'drawOn', 'shake', 'penTrail', 'zoomCallout']);

export interface FxEffect {
  kind: FxKind;
  /** The element the effect points at, when it has one. */
  target?: string;
  /** A board rectangle, when there is no element id (for example a free region). */
  rect?: Rect;
  label?: string;
  tone?: 'ok' | 'bad';
  /** Duration in milliseconds. Clamped to 200..2500. */
  ms?: number;
}

export interface FxBeat {
  /** Milliseconds after the previous beat started. Defaults to DEFAULT_BEAT_MS. */
  delay?: number;
  effects: FxEffect[];
}

export const DEFAULT_BEAT_MS = 700;
export const MAX_BEATS = 12;
export const MAX_EFFECTS_PER_BEAT = 6;
const MIN_MS = 200;
const MAX_MS = 2500;

export type FxListener = (effect: FxEffect & { id: number }) => void;

export interface FxBus {
  emit: (effect: FxEffect) => number;
  subscribe: (listener: FxListener) => () => void;
  listenerCount: () => number;
}

/** A small publish and subscribe bus. Listeners that throw do not stop the others. */
export function createFxBus(): FxBus {
  const listeners = new Set<FxListener>();
  let seq = 0;
  return {
    emit(effect) {
      seq += 1;
      const event = { ...effect, id: seq };
      for (const listener of [...listeners]) {
        try {
          listener(event);
        } catch {
          // A broken listener must not stop the board or the other listeners.
        }
      }
      return seq;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    listenerCount: () => listeners.size,
  };
}

/** The one bus the board listens to. */
export const agentFx: FxBus = createFxBus();

const isKind = (value: unknown): value is FxKind => typeof value === 'string' && (FX_KINDS as readonly string[]).includes(value);

const finiteNumber = (value: unknown): number | undefined => {
  const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  return typeof n === 'number' && Number.isFinite(n) ? n : undefined;
};

const rectOf = (value: unknown): Rect | undefined => {
  if (!value || typeof value !== 'object') return undefined;
  const r = value as Record<string, unknown>;
  const x = finiteNumber(r.x);
  const y = finiteNumber(r.y);
  const w = finiteNumber(r.w);
  const h = finiteNumber(r.h);
  if (x === undefined || y === undefined || w === undefined || h === undefined || w <= 0 || h <= 0) return undefined;
  return { x, y, w, h };
};

/** Reads one effect from loose model output. Returns null when the kind is unknown. */
export function sanitizeEffect(raw: unknown): FxEffect | null {
  if (!raw || typeof raw !== 'object') return null;
  const src = raw as Record<string, unknown>;
  if (!isKind(src.kind)) return null;
  const effect: FxEffect = { kind: src.kind };
  if (typeof src.target === 'string' && src.target.trim()) effect.target = src.target.trim().slice(0, 64);
  const rect = rectOf(src.rect);
  if (rect) effect.rect = rect;
  if (typeof src.label === 'string' && src.label.trim()) effect.label = src.label.trim().slice(0, 60);
  if (src.tone === 'ok' || src.tone === 'bad') effect.tone = src.tone;
  const ms = finiteNumber(src.ms);
  if (ms !== undefined) effect.ms = Math.min(MAX_MS, Math.max(MIN_MS, Math.round(ms)));
  return effect;
}

/** Reads the beats an agent reply sends. Bad parts are dropped; the caps keep one reply cheap. */
export function sanitizeBeats(raw: unknown): FxBeat[] {
  if (!Array.isArray(raw)) return [];
  const beats: FxBeat[] = [];
  for (const item of raw.slice(0, MAX_BEATS)) {
    if (!item || typeof item !== 'object') continue;
    const src = item as Record<string, unknown>;
    const list = Array.isArray(src.effects) ? src.effects : [src];
    const effects = list
      .slice(0, MAX_EFFECTS_PER_BEAT)
      .map(sanitizeEffect)
      .filter((e): e is FxEffect => e !== null);
    if (effects.length === 0) continue;
    const delay = finiteNumber(src.delay);
    beats.push({ effects, ...(delay !== undefined ? { delay: Math.min(5000, Math.max(0, delay)) } : {}) });
  }
  return beats;
}

/** Still versions of moving effects, for reduced motion. Nothing is lost: the same target is marked. */
export function reduceMotion(effect: FxEffect): FxEffect {
  if (!MOTION_KINDS.has(effect.kind)) return { ...effect, ms: 0 };
  if (effect.kind === 'shake') return { ...effect, kind: 'stamp', ms: 0 };
  if (effect.kind === 'drawOn' || effect.kind === 'penTrail') return { ...effect, kind: 'appear', ms: 0 };
  return { ...effect, kind: effect.kind === 'pulse' || effect.kind === 'sweep' ? 'spotlight' : 'appear', ms: 0 };
}

/** Effects for an action batch that did not say which effect it wants. */
export function defaultEffectsFor(actionTypes: string[]): FxEffect[] {
  const out: FxEffect[] = [];
  const seen = new Set<FxKind>();
  const add = (kind: FxKind): void => {
    if (seen.has(kind) || out.length >= MAX_EFFECTS_PER_BEAT) return;
    seen.add(kind);
    out.push({ kind });
  };
  for (const type of actionTypes) {
    if (type === 'annotate') add('drawOn');
    else if (type === 'delete' || type === 'clearRegion') add('disappear');
    else if (type === 'move' || type === 'arrange' || type === 'align' || type === 'distribute') add('laserTrail');
    else if (type === 'update' || type === 'replaceText' || type === 'restyle') add('pulse');
    else if (type === 'camera.focus' || type === 'camera.fit') add('spotlight');
    else if (type === 'check') add('stamp');
    else add('appear');
  }
  return out;
}

/** Start time of every beat, in milliseconds from the first one. */
export function beatStarts(beats: FxBeat[]): number[] {
  const starts: number[] = [];
  let t = 0;
  beats.forEach((beat, i) => {
    if (i > 0) t += beat.delay ?? DEFAULT_BEAT_MS;
    starts.push(t);
  });
  return starts;
}

export interface ScheduleOptions {
  reducedMotion?: boolean;
  bus?: FxBus;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (handle: unknown) => void;
}

/**
 * Plays beats in order on the bus. The first beat starts at once; each next beat
 * starts after its delay. Returns a cancel function that stops everything not yet played
 * (used when the member pans, or when a new turn starts).
 */
export function scheduleBeats(beats: FxBeat[], options: ScheduleOptions = {}): () => void {
  const bus = options.bus ?? agentFx;
  const setTimer = options.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
  const clearTimer = options.clearTimer ?? ((h) => clearTimeout(h as ReturnType<typeof setTimeout>));
  const handles: unknown[] = [];
  let cancelled = false;
  const starts = beatStarts(beats.slice(0, MAX_BEATS));
  beats.slice(0, MAX_BEATS).forEach((beat, i) => {
    const play = (): void => {
      if (cancelled) return;
      for (const effect of beat.effects) bus.emit(options.reducedMotion ? reduceMotion(effect) : effect);
    };
    if (starts[i] === 0) play();
    else handles.push(setTimer(play, starts[i]));
  });
  return () => {
    cancelled = true;
    for (const h of handles) clearTimer(h);
  };
}
