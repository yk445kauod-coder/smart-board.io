/**
 * DOM-free scheduler for the cursor swarm. Given a batch of elements, it works out when
 * each one starts, where its cursors are and how much of it is revealed at any moment,
 * and reports that through a small host interface. Time comes only from the host's
 * scheduler, so tests can drive it with fake timers.
 */
import {
  type ElementPlan,
  type Point,
  type Rect,
  type RevealDir,
  type SwarmKind,
  cursorAlpha,
  cursorCount,
  cursorPose,
  elementDurationMs,
  planElement,
  planProgress,
  seededRandom,
} from './geometry';

export interface SwarmItem {
  id: string;
  kind: SwarmKind;
  rect: Rect;
  /** Board-space polyline, used by connectors. */
  path?: Point[] | null;
  color?: string;
}

export interface SwarmOptions {
  /** Where the cursors come from, in board coordinates (screen edge or AI panel). */
  origin: Point;
  /** 1 is normal speed, 2 is twice as fast. */
  speed?: number;
  /** Maximum cursors per element, from the device cap. */
  cap?: number;
  seed?: number;
  reducedMotion?: boolean;
  /** Longest a whole batch may take, in ms. Later elements start sooner when a batch is long. */
  maxBatchMs?: number;
}

export interface CursorDraw {
  x: number;
  y: number;
  color: string;
  alpha: number;
}

export interface SwarmHost {
  now(): number;
  schedule(cb: () => void): number;
  cancel(handle: number): void;
  /** Progress 0 to 1 of an element, with its reveal direction. */
  reveal(id: string, dir: RevealDir, progress: number): void;
  /** Element finished or skipped: remove its reveal mask. */
  clearReveal(id: string): void;
  /** Cursors for this frame in board coordinates. Called with an empty list to clear. */
  draw(cursors: CursorDraw[]): void;
  done(): void;
}

export interface SwarmRun {
  skip(): void;
  readonly finished: boolean;
}

interface Live {
  id: string;
  plan: ElementPlan;
  startMs: number;
  lastProgress: number;
  finished: boolean;
}

/** Longest frame step counted, so a tab coming back from hidden does not jump the animation. */
const MAX_STEP_MS = 100;
/** Gap between the start of one element and the next, before the batch is compressed. */
const MIN_STAGGER_MS = 160;
/** Share of the previous element's time after which the next element may start. */
const OVERLAP = 0.5;
const DEFAULT_BATCH_MS = 12000;

/** Start offsets: each element starts after the previous one has half finished. */
export function staggerStarts(durations: number[], maxBatchMs: number): number[] {
  const raw: number[] = [];
  let t = 0;
  for (let i = 0; i < durations.length; i += 1) {
    raw.push(t);
    t += Math.max(MIN_STAGGER_MS, durations[i] * OVERLAP);
  }
  const last = durations.length ? raw[raw.length - 1] + durations[durations.length - 1] : 0;
  if (last <= maxBatchMs) return raw;
  const k = maxBatchMs / last;
  return raw.map((s) => s * k);
}

function maskProgress(plan: ElementPlan, tau: number): number {
  return planProgress(plan, tau);
}

/**
 * Start building a batch. Elements are in logical order (first item first). Returns a run
 * handle: skip() completes everything at once, clears every mask and calls done().
 */
export function startSwarm(items: SwarmItem[], opts: SwarmOptions, host: SwarmHost): SwarmRun {
  const speed = opts.speed ?? 1;
  const cap = opts.cap ?? 40;
  const rand = seededRandom(opts.seed ?? 1);
  let finished = false;
  let elapsed = 0;
  let lastNow = host.now();
  let handle: number | null = null;

  if (opts.reducedMotion || items.length === 0) {
    for (const it of items) host.clearReveal(it.id);
    host.draw([]);
    finished = true;
    host.done();
    return { skip: () => undefined, get finished() { return true; } };
  }

  const durations = items.map((it) => elementDurationMs(it.rect, speed));
  const starts = staggerStarts(durations, (opts.maxBatchMs ?? DEFAULT_BATCH_MS) / speed);
  const live: Live[] = items.map((it, i) => {
    const count = cursorCount(it.rect, cap);
    const plan = planElement({
      rect: it.rect,
      path: it.path ?? null,
      kind: it.kind,
      origin: opts.origin,
      count,
      duration: durations[i],
      color: it.color,
      rand,
    });
    return { id: it.id, plan, startMs: starts[i], lastProgress: -1, finished: false };
  });
  const pool: CursorDraw[] = [];
  const frame: CursorDraw[] = [];

  const finish = (): void => {
    if (finished) return;
    finished = true;
    if (handle !== null) host.cancel(handle);
    handle = null;
    for (const l of live) {
      if (!l.finished) host.clearReveal(l.id);
    }
    host.draw([]);
    host.done();
  };

  const tick = (): void => {
    handle = null;
    if (finished) return;
    const now = host.now();
    elapsed += Math.min(MAX_STEP_MS, Math.max(0, now - lastNow)) * speed;
    lastNow = now;
    frame.length = 0;
    let pending = 0;
    for (const l of live) {
      if (l.finished) continue;
      const tau = elapsed - l.startMs;
      if (tau < 0) {
        pending += 1;
        continue;
      }
      if (tau >= l.plan.duration) {
        l.finished = true;
        host.clearReveal(l.id);
        continue;
      }
      const progress = maskProgress(l.plan, tau);
      if (Math.abs(progress - l.lastProgress) > 0.001) {
        host.reveal(l.id, l.plan.dir, progress);
        l.lastProgress = progress;
      }
      for (const track of l.plan.tracks) {
        const alpha = cursorAlpha(l.plan, track, tau);
        if (alpha <= 0) continue;
        const p = cursorPose(l.plan, track, tau);
        let d = pool.pop();
        if (!d) d = { x: 0, y: 0, color: track.color, alpha: 0 };
        d.x = p.x;
        d.y = p.y;
        d.color = track.color;
        d.alpha = alpha;
        frame.push(d);
      }
    }
    host.draw(frame);
    for (const d of frame) pool.push(d);
    if (pending === 0 && live.every((l) => l.finished)) {
      finish();
      return;
    }
    handle = host.schedule(tick);
  };

  handle = host.schedule(tick);
  return {
    skip: finish,
    get finished() {
      return finished;
    },
  };
}
