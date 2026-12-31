/**
 * Timeline core for the motion engine.
 *
 * A timeline holds tracks. A track animates one property of one named target
 * through keyframes, each with its own easing. Sampling is pure: sample(t)
 * depends only on t, so seeking to the same time always gives the same frame.
 * Playback (play, pause, seek, speed, loop/yoyo) only moves the clock; it never
 * changes the samples.
 *
 * Targets are plain string names (a layer id, or a board element id). The
 * timeline can also keep a box per target (bbox) so a director or swarm can
 * ask where something is.
 */

import { resolveEase, type EaseFn, type EaseSpec } from './easing';

export type LoopMode = 'none' | 'loop' | 'yoyo';

export interface Keyframe {
  /** Time in ms from the start of the timeline. */
  at: number;
  value: number;
  /** Easing used from this key to the next one. */
  ease?: EaseSpec;
}

interface CompiledKey { at: number; value: number; ease: EaseFn }

export interface Box { x: number; y: number; w: number; h: number }

export interface BeatEvent { name: string; at: number; loop: number }

export interface TimelineOptions {
  duration: number;
  loop?: LoopMode;
  speed?: number;
}

export const MAX_TIMELINE_MS = 20000;
export const MIN_SPEED = 0.1;
export const MAX_SPEED = 4;
/** One long frame (a background tab, a GC pause) moves the clock by at most this much. */
const MAX_STEP_MS = 100;

export class Timeline {
  readonly duration: number;
  readonly loop: LoopMode;
  private speedValue: number;
  private clock = 0;
  private playing = false;
  private readonly tracks = new Map<string, CompiledKey[]>();
  private readonly labels = new Map<string, number>();
  private readonly boxes = new Map<string, Box>();
  private readonly beatListeners = new Set<(e: BeatEvent) => void>();
  private readonly endListeners = new Set<() => void>();
  private readonly out = new Map<string, number>();
  private ended = false;

  constructor(options: TimelineOptions) {
    const d = Number.isFinite(options.duration) ? options.duration : 1000;
    this.duration = Math.min(MAX_TIMELINE_MS, Math.max(1, d));
    this.loop = options.loop ?? 'none';
    this.speedValue = clampSpeed(options.speed ?? 1);
  }

  /** Add keyframes for target.prop. Keys are sorted by time; equal times keep their order. */
  track(target: string, prop: string, keys: Keyframe[]): void {
    const compiled = keys
      .filter((k) => Number.isFinite(k.at) && Number.isFinite(k.value))
      .map((k, i) => ({ at: Math.max(0, k.at), value: k.value, ease: resolveEase(k.ease), i }))
      .sort((a, b) => a.at - b.at || a.i - b.i)
      .map(({ at, value, ease }) => ({ at, value, ease }));
    if (compiled.length === 0) return;
    this.tracks.set(`${target}.${prop}`, compiled);
  }

  /** Tween from one value to another over [from, to] ms with one easing. */
  tween(target: string, prop: string, from: number, to: number, start: number, dur: number, ease: EaseSpec = 'outCubic'): void {
    this.track(target, prop, [
      { at: start, value: from, ease },
      { at: start + Math.max(0, dur), value: to },
    ]);
  }

  /** Name a moment on the timeline. Labels fire onBeat when playback passes them. */
  label(name: string, at: number): void {
    if (!name) return;
    this.labels.set(name, Math.max(0, Math.min(this.duration, at)));
  }

  labelAt(name: string): number | undefined {
    return this.labels.get(name);
  }

  /** Value of one track at time t, or undefined when the track does not exist. */
  value(target: string, prop: string, t: number): number | undefined {
    const keys = this.tracks.get(`${target}.${prop}`);
    if (!keys) return undefined;
    return evaluate(keys, t);
  }

  /** Every track's value at time t, keyed "target.prop". The same map is reused: copy it to keep it. */
  sample(t: number): Map<string, number> {
    const at = this.localTime(t);
    this.out.clear();
    for (const [key, keys] of this.tracks) this.out.set(key, evaluate(keys, at));
    return this.out;
  }

  /** Map a global time to the timeline's own time, for loop and yoyo modes. */
  localTime(t: number): number {
    const safe = Number.isFinite(t) ? Math.max(0, t) : 0;
    if (this.loop === 'none') return Math.min(this.duration, safe);
    const cycle = Math.floor(safe / this.duration);
    const r = safe - cycle * this.duration;
    if (this.loop === 'yoyo' && cycle % 2 === 1) return this.duration - r;
    return r;
  }

  /** Stagger helper: start times for count items, step ms apart, beginning at start. */
  static staggerOffsets(count: number, start: number, step: number): number[] {
    return Array.from({ length: Math.max(0, Math.floor(count)) }, (_, i) => start + i * Math.max(0, step));
  }

  /** Sequence helper: start times that run items one after another with a gap. */
  static chainStarts(durations: number[], gap = 0, start = 0): number[] {
    const out: number[] = [];
    let cursor = start;
    for (const d of durations) {
      out.push(cursor);
      cursor += Math.max(0, d) + Math.max(0, gap);
    }
    return out;
  }

  /** Where a target is on the board or slide, if someone set it. */
  setBox(target: string, box: Box): void {
    this.boxes.set(target, box);
  }

  bbox(target: string): Box | undefined {
    return this.boxes.get(target);
  }

  /** Every target that has a box, with its box. */
  allBoxes(): Array<[string, Box]> {
    return [...this.boxes.entries()];
  }

  // ---- playback -------------------------------------------------------------

  play(): void {
    if (this.ended && this.loop === 'none') this.clock = 0;
    this.ended = false;
    this.playing = true;
  }

  pause(): void {
    this.playing = false;
  }

  isPlaying(): boolean {
    return this.playing;
  }

  get time(): number {
    return this.clock;
  }

  get speed(): number {
    return this.speedValue;
  }

  setSpeed(s: number): void {
    this.speedValue = clampSpeed(s);
  }

  /** Move the playhead without changing the play state. Beats are not fired by seeking. */
  seek(ms: number): void {
    const v = Number.isFinite(ms) ? ms : 0;
    this.clock = this.loop === 'none' ? Math.min(this.duration, Math.max(0, v)) : Math.max(0, v);
    this.ended = this.loop === 'none' && this.clock >= this.duration;
  }

  /** Go back to the start and play again (the replay button). */
  restart(): void {
    this.clock = 0;
    this.ended = false;
    this.playing = true;
  }

  /** Advance the clock by a real frame delta. Returns true while anything still moves. */
  tick(dtMs: number): boolean {
    if (!this.playing) return false;
    const dt = Number.isFinite(dtMs) ? Math.min(MAX_STEP_MS, Math.max(0, dtMs)) : 0;
    const before = this.clock;
    const next = before + dt * this.speedValue;
    if (this.loop === 'none' && next >= this.duration) {
      this.clock = this.duration;
      this.fireBeats(before, this.duration);
      this.playing = false;
      this.ended = true;
      for (const cb of this.endListeners) cb();
      return false;
    }
    this.clock = next;
    this.fireBeats(before, next);
    return true;
  }

  /** Called when playback passes a label. Returns an unsubscribe function. */
  onBeat(cb: (e: BeatEvent) => void): () => void {
    this.beatListeners.add(cb);
    return () => this.beatListeners.delete(cb);
  }

  /** Called once when a non-looping timeline reaches its end. Returns an unsubscribe function. */
  onEnd(cb: () => void): () => void {
    this.endListeners.add(cb);
    return () => this.endListeners.delete(cb);
  }

  private fireBeats(from: number, to: number): void {
    if (this.beatListeners.size === 0 || to <= from) return;
    const loopIndex = this.loop === 'none' ? 0 : Math.floor(to / this.duration);
    for (const [name, at] of this.labels) {
      if (at > from && at <= to) {
        for (const cb of this.beatListeners) cb({ name, at, loop: loopIndex });
      }
    }
  }
}

function clampSpeed(s: number): number {
  if (!Number.isFinite(s)) return 1;
  return Math.min(MAX_SPEED, Math.max(MIN_SPEED, s));
}

function evaluate(keys: CompiledKey[], t: number): number {
  const first = keys[0]!;
  const last = keys[keys.length - 1]!;
  if (t <= first.at) return first.value;
  if (t >= last.at) return last.value;
  for (let i = 0; i < keys.length - 1; i += 1) {
    const a = keys[i]!;
    const b = keys[i + 1]!;
    if (t >= a.at && t <= b.at) {
      const span = b.at - a.at;
      if (span <= 0) return b.value;
      const p = (t - a.at) / span;
      const e: EaseFn = a.ease;
      return a.value + (b.value - a.value) * e(p);
    }
  }
  return last.value;
}
