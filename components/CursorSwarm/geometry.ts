/**
 * Pure maths for the cursor swarm: flight paths, per-cursor slices of an element,
 * reveal progress and timing. No DOM, no clock: everything here is a function of
 * elapsed time and a random source, so it can be tested with fake timers.
 *
 * All positions are in board coordinates (the React Flow canvas units), so the
 * cursors stay glued to the board under pan, zoom and camera moves.
 */

export interface Point {
  x: number;
  y: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** How an element is drawn. Each kind has its own cursor choreography. */
export type SwarmKind = 'text' | 'card' | 'connector' | 'image';

/** Direction the reveal front travels: top to bottom, or left to right. */
export type RevealDir = 'down' | 'right';

export const MIN_ELEMENT_MS = 600;
export const MAX_ELEMENT_MS = 2500;
export const MIN_CURSORS = 20;
export const DESKTOP_MAX_CURSORS = 40;
export const LIGHT_MAX_CURSORS = 20;
/** Share of an element's time spent flying the cursors in before drawing starts. */
export const ARRIVE_AT = 0.4;
/** Share of the drawing window a card spends tracing its outline before it fills. */
export const TRACE_SHARE = 0.5;
/** Longest a cursor waits before its flight (share of the element duration). */
const MAX_START_DELAY = 0.12;
/** Fraction of the element time at the end in which cursors fade and drift away. */
const DISPERSE_AT = 0.85;

export const CURSOR_PALETTE = ['#f59e0b', '#10b981', '#3b82f6', '#ec4899', '#8b5cf6', '#14b8a6', '#f97316', '#84cc16'];

export const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
export const clamp01 = (v: number): number => clamp(v, 0, 1);

export function easeInOutCubic(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

/**
 * Time an element takes to build, in milliseconds. Small items take about 0.6 s, big
 * ones up to 2.5 s. The speed multiplier divides the time (2 = twice as fast).
 */
export function elementDurationMs(rect: Rect, speed = 1): number {
  const size = Math.sqrt(Math.max(0, rect.w * rect.h));
  const base = MIN_ELEMENT_MS + (MAX_ELEMENT_MS - MIN_ELEMENT_MS) * clamp01(size / 600);
  return Math.round(clamp(base, MIN_ELEMENT_MS, MAX_ELEMENT_MS) / Math.max(0.1, speed));
}

/** Cursors for one element: grows with the element's size, never below 20 nor above the device cap. */
export function cursorCount(rect: Rect, cap: number): number {
  const size = Math.sqrt(Math.max(0, rect.w * rect.h));
  const wanted = Math.round(12 + size / 30);
  return Math.max(MIN_CURSORS, Math.min(cap, wanted));
}

/** Lines of text a block shows as it is revealed, so the front steps line by line. */
export function revealSteps(rect: Rect): number {
  return clamp(Math.round(rect.h / 40), 2, 24);
}

/** Position on the outline of a rectangle, clockwise from the top-left corner, s in [0,1). */
export function perimeterPoint(rect: Rect, s: number): Point {
  const p = ((s % 1) + 1) % 1;
  const per = 2 * (rect.w + rect.h);
  let d = p * per;
  if (d <= rect.w) return { x: rect.x + d, y: rect.y };
  d -= rect.w;
  if (d <= rect.h) return { x: rect.x + rect.w, y: rect.y + d };
  d -= rect.h;
  if (d <= rect.w) return { x: rect.x + rect.w - d, y: rect.y + rect.h };
  d -= rect.w;
  return { x: rect.x, y: rect.y + rect.h - d };
}

/** Point on a polyline at fraction s (0 to 1 by length). */
export function pointOnPath(points: Point[], s: number): Point {
  if (points.length === 0) return { x: 0, y: 0 };
  if (points.length === 1) return points[0];
  const lengths: number[] = [];
  let total = 0;
  for (let i = 1; i < points.length; i += 1) {
    const len = Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
    lengths.push(len);
    total += len;
  }
  if (total === 0) return points[0];
  let d = clamp01(s) * total;
  for (let i = 0; i < lengths.length; i += 1) {
    if (d <= lengths[i] || i === lengths.length - 1) {
      const f = lengths[i] === 0 ? 0 : clamp01(d / lengths[i]);
      const a = points[i];
      const b = points[i + 1];
      return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
    }
    d -= lengths[i];
  }
  return points[points.length - 1];
}

export function bboxOf(points: Point[]): Rect {
  if (points.length === 0) return { x: 0, y: 0, w: 0, h: 0 };
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const x0 = Math.min(...xs);
  const y0 = Math.min(...ys);
  return { x: x0, y: y0, w: Math.max(...xs) - x0, h: Math.max(...ys) - y0 };
}

export function unionRects(rects: Rect[]): Rect | null {
  if (rects.length === 0) return null;
  const x0 = Math.min(...rects.map((r) => r.x));
  const y0 = Math.min(...rects.map((r) => r.y));
  const x1 = Math.max(...rects.map((r) => r.x + r.w));
  const y1 = Math.max(...rects.map((r) => r.y + r.h));
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/**
 * A flight from start to end: a cubic curve with a bow to one side and a small
 * wobble that dies out at both ends, so the cursor lands exactly on the target.
 */
export function planFlight(start: Point, end: Point, rand: () => number): (t: number) => Point {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 1) return () => ({ x: end.x, y: end.y });
  const nx = -dy / dist;
  const ny = dx / dist;
  const side = rand() < 0.5 ? -1 : 1;
  const bow = dist * (0.12 + 0.18 * rand()) * side;
  const c1 = { x: start.x + dx * 0.3 + nx * bow, y: start.y + dy * 0.3 + ny * bow };
  const c2 = { x: start.x + dx * 0.7 + nx * bow * 0.6, y: start.y + dy * 0.7 + ny * bow * 0.6 };
  const wobbleAmp = Math.min(30, dist * 0.03);
  const wobbleFreq = 1.5 + rand() * 2;
  const phase = rand() * Math.PI * 2;
  return (t: number) => {
    const u = clamp01(t);
    const e = easeInOutCubic(u);
    const mt = 1 - e;
    const a = mt * mt * mt;
    const b = 3 * mt * mt * e;
    const c = 3 * mt * e * e;
    const d = e * e * e;
    const x = a * start.x + b * c1.x + c * c2.x + d * end.x;
    const y = a * start.y + b * c1.y + c * c2.y + d * end.y;
    const w = Math.sin(Math.PI * u) * wobbleAmp * Math.sin(Math.PI * 2 * wobbleFreq * u + phase);
    return { x: x + nx * w, y: y + ny * w };
  };
}

/** Front progress in [0,1] for a time inside the element (0 before the drawing window starts). */
export function frontAt(tau: number, duration: number): number {
  const start = ARRIVE_AT * duration;
  return easeInOutCubic(clamp01((tau - start) / Math.max(1, duration - start)));
}

/** Snap progress to whole lines, easing inside each line. */
export function steppedProgress(p: number, steps: number): number {
  if (steps <= 1) return clamp01(p);
  const v = clamp01(p) * steps;
  const whole = Math.min(steps, Math.floor(v));
  if (whole >= steps) return 1;
  return (whole + easeInOutCubic(v - whole)) / steps;
}

/** Deterministic random source (mulberry32) so a batch looks the same when replayed. */
export function seededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface CursorTrack {
  index: number;
  /** When the cursor leaves its origin, in ms from the element start. */
  departMs: number;
  color: string;
  /** Flight from the origin to where the cursor starts drawing. */
  flight: (t: number) => Point;
  /** Lateral slice of the front this cursor is responsible for (0 to 1). */
  slice: { a: number; b: number };
  /** Number of back-and-forth passes across the slice. */
  passes: number;
  phase: number;
  /** Starting point on the outline (cards) or on the path (connectors). */
  entry: Point;
}

export interface ElementPlan {
  kind: SwarmKind;
  dir: RevealDir;
  rect: Rect;
  path: Point[] | null;
  duration: number;
  steps: number;
  tracks: CursorTrack[];
}

export interface PlanInput {
  rect: Rect;
  path?: Point[] | null;
  kind: SwarmKind;
  origin: Point;
  count: number;
  duration: number;
  color?: string;
  rand: () => number;
}

/**
 * Everything a cursor needs to know to build one element: where each one comes from,
 * which slice of the element it draws and when. The front direction comes from the kind
 * and the shape: connectors follow their longer side.
 */
export function planElement(input: PlanInput): ElementPlan {
  const { rect, kind, origin, count, duration, rand } = input;
  const path = input.path && input.path.length >= 2 ? input.path : null;
  const dir: RevealDir = kind === 'connector' ? (rect.w >= rect.h ? 'right' : 'down') : 'down';
  const steps = kind === 'text' || kind === 'card' ? revealSteps(rect) : kind === 'image' ? 3 : 1;
  const tracks: CursorTrack[] = [];
  for (let i = 0; i < count; i += 1) {
    const departMs = Math.round(rand() * MAX_START_DELAY * duration);
    const lateralA = i / count;
    const lateralB = (i + 1) / count;
    let entry: Point;
    if (kind === 'connector') {
      entry = path ? path[0] : { x: rect.x, y: rect.y + rect.h / 2 };
    } else if (kind === 'card') {
      entry = perimeterPoint(rect, lateralA);
    } else {
      entry = { x: rect.x + ((lateralA + lateralB) / 2) * rect.w, y: rect.y };
    }
    const arriveMs = ARRIVE_AT * duration;
    const flightStart = origin.x + (rand() - 0.5) * 60;
    const flight = planFlight(
      { x: flightStart, y: origin.y + (rand() - 0.5) * 60 },
      entry,
      rand,
    );
    tracks.push({
      index: i,
      departMs: Math.min(departMs, Math.round(arriveMs * 0.9)),
      color: input.color ?? CURSOR_PALETTE[i % CURSOR_PALETTE.length],
      flight,
      slice: { a: lateralA, b: lateralB },
      passes: kind === 'image' ? 4 : 2 + Math.floor(rand() * 2),
      phase: rand() * Math.PI * 2,
      entry,
    });
  }
  return { kind, dir, rect, path, duration, steps, tracks };
}

/** Reveal progress of an element plan at a time: cards trace their outline first, then fill. */
export function planProgress(plan: ElementPlan, tau: number): number {
  if (plan.kind === 'card') {
    const fillFrom = ARRIVE_AT * plan.duration + TRACE_SHARE * (1 - ARRIVE_AT) * plan.duration;
    if (tau < fillFrom) return 0;
    const fillLen = Math.max(1, plan.duration - fillFrom);
    return steppedProgress(easeInOutCubic(clamp01((tau - fillFrom) / fillLen)), plan.steps);
  }
  return steppedProgress(frontAt(tau, plan.duration), plan.steps);
}

/**
 * Where a cursor is at a time inside its element, in board coordinates. Before it departs
 * it is at its origin; it flies in, then draws its slice of the front (or its share of the
 * outline for a card, or the path for a connector). After the element is done it disperses.
 */
export function cursorPose(plan: ElementPlan, track: CursorTrack, tau: number): Point {
  const arriveMs = ARRIVE_AT * plan.duration;
  const flightSpan = Math.max(1, arriveMs - track.departMs);
  const disperseStart = DISPERSE_AT * plan.duration;
  let pos: Point;
  if (tau <= track.departMs) {
    pos = track.flight(0);
  } else if (tau < arriveMs) {
    pos = track.flight((tau - track.departMs) / flightSpan);
  } else if (plan.kind === 'card' && tau < planFilling(plan)) {
    const traceT = clamp01((tau - arriveMs) / Math.max(1, planFilling(plan) - arriveMs));
    pos = perimeterPoint(plan.rect, track.slice.a + (track.slice.b - track.slice.a) * traceT);
  } else if (plan.kind === 'connector' && plan.path) {
    const progress = planProgress(plan, tau);
    const lag = track.index * 0.012;
    const wiggle = Math.sin(tau / 90 + track.phase) * 5;
    const base = pointOnPath(plan.path, clamp01(progress - lag));
    pos = { x: base.x, y: base.y + wiggle };
  } else {
    const progress = planProgress(plan, tau);
    const span = Math.max(1, plan.duration - ARRIVE_AT * plan.duration);
    const t = clamp01((tau - ARRIVE_AT * plan.duration) / span);
    const sweep = 0.5 + 0.5 * Math.sin(Math.PI * 2 * track.passes * t + track.phase);
    const lateral = track.slice.a + (track.slice.b - track.slice.a) * sweep;
    const front = plan.dir === 'down'
      ? { x: plan.rect.x + lateral * plan.rect.w, y: plan.rect.y + progress * plan.rect.h }
      : { x: plan.rect.x + progress * plan.rect.w, y: plan.rect.y + lateral * plan.rect.h };
    if (plan.kind === 'card') {
      const glideSpan = Math.max(1, plan.duration * 0.08);
      const glide = clamp01((tau - planFilling(plan)) / glideSpan);
      const from = perimeterPoint(plan.rect, track.slice.a);
      pos = { x: from.x + (front.x - from.x) * glide, y: from.y + (front.y - from.y) * glide };
    } else {
      pos = front;
    }
  }
  if (tau > disperseStart) {
    const k = clamp01((tau - disperseStart) / Math.max(1, plan.duration - disperseStart));
    const cx = plan.rect.x + plan.rect.w / 2;
    const cy = plan.rect.y + plan.rect.h / 2;
    pos = { x: pos.x + (pos.x - cx) * 0.25 * k, y: pos.y + (pos.y - cy) * 0.25 * k };
  }
  return pos;
}

/** Time at which a card's outline trace ends and its fill begins. */
function planFilling(plan: ElementPlan): number {
  return ARRIVE_AT * plan.duration + TRACE_SHARE * (1 - ARRIVE_AT) * plan.duration;
}

/** Opacity of a cursor: fades in as it departs and out as the element disperses. */
export function cursorAlpha(plan: ElementPlan, track: CursorTrack, tau: number): number {
  if (tau < track.departMs) return 0;
  const inT = clamp01((tau - track.departMs) / 120);
  const disperseStart = DISPERSE_AT * plan.duration;
  const outT = tau > disperseStart ? clamp01(1 - (tau - disperseStart) / Math.max(1, plan.duration - disperseStart)) : 1;
  return inT * outT;
}
