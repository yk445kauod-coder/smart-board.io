/**
 * Adapter between the AI Teacher's board and the upstream cursor-swarm planner and painter
 * (vendored in ./vendor/cursor-swarm-build, MIT, see its NOTICE.md).
 *
 * The planner runs once per batch, in the screen coordinates of the viewport at that moment.
 * Each frame the painter draws in those coordinates through one affine transform, so the
 * cursors stay on the elements when the member or the camera pans or zooms during a batch.
 * Each new node is revealed with a clip-path that follows its planned progress: hidden before
 * its cursor arrives, sweeping in while it is drawn, then the clip is removed.
 *
 * Nothing here touches React state, and nothing touches the board data: the nodes are already
 * in the state when a batch starts, so undo and save never see the effect.
 */
import { buildPlan, type Plan, type PlannedLayer } from './vendor/cursor-swarm-build/plan';
import { drawFrame } from './vendor/cursor-swarm-build/draw';
import { DEFAULT_CURSOR } from './vendor/cursor-swarm-build/cursor';
import type { Layer, LayerKind, StyledElement } from './vendor/cursor-swarm-build/layers';
import type { Box } from './vendor/cursor-swarm-build/geometry';

export interface Viewport {
  x: number;
  y: number;
  zoom: number;
}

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

export type SwarmKind = 'text' | 'card' | 'connector' | 'image';

export interface SwarmItem {
  id: string;
  kind: SwarmKind;
  /** Board coordinates (React Flow units), not screen pixels. */
  rect: Rect;
  /** Connectors: board-space points. The outline is drawn around their bounding box. */
  path?: Point[] | null;
  rtl?: boolean;
  /** Text only: how many characters the cursor types (sets the time it takes). */
  chars?: number;
}

export interface SwarmBuildOptions {
  /** Target length of the build in milliseconds. Long batches are squeezed to fit. */
  durationMs?: number;
  /** Cursor colours, used in turn. Defaults to the upstream palette. */
  colors?: string[];
  /** Cursor count. Defaults to a number that grows with the batch: 24 to 40, or 20 on low-end machines. */
  cursors?: number;
  /** Playback speed multiplier. Defaults to 1. */
  speed?: number;
}

export interface SwarmRun {
  readonly finished: boolean;
  /** Finish now: masks and cursors go, the board shows its final state. */
  skip(): void;
}

/** Time and frame scheduling, injectable so the lifecycle can be tested with a fake clock. */
export interface SwarmClock {
  now(): number;
  schedule(cb: () => void): number;
  cancel(handle: number): void;
}

const CURSOR_MIN = 24;
const CAP_LIGHT = 20;
const CAP_DESKTOP = 40;
const FALLBACK_VIEW = { w: 800, h: 600 };
const KIND_TO_LAYER: Record<SwarmKind, LayerKind> = { text: 'text', image: 'media', card: 'box', connector: 'box' };

/** Device-capped cursor count: low-end machines get 20, others 40. */
export function deviceCursorCap(): number {
  const cores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency : undefined;
  return cores !== undefined && cores <= 4 ? CAP_LIGHT : CAP_DESKTOP;
}

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Between 24 and the cap for a batch; grows with the square root of the batch size. */
export function cursorCountFor(itemCount: number, cap: number): number {
  const floor = Math.min(CURSOR_MIN, cap);
  return Math.min(cap, Math.max(floor, Math.round(Math.sqrt(itemCount) * 6)));
}

/** Board rectangle of a React Flow node, from its position and measured or stored size. */
export function nodeBoardRect(node: { position: Point; width?: number | null; height?: number | null; data?: unknown }): Rect {
  const d = (node.data ?? {}) as { width?: number; height?: number };
  return {
    x: node.position.x,
    y: node.position.y,
    w: node.width ?? d.width ?? 160,
    h: node.height ?? d.height ?? 80,
  };
}

export function kindOf(type: string | undefined): SwarmKind {
  if (type === 'image') return 'image';
  if (type === 'arrow') return 'connector';
  if (type === 'text') return 'text';
  return 'card';
}

/** Bounding box of board points. */
export function bboxOfPoints(points: Point[]): Rect {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const p of points) {
    x0 = Math.min(x0, p.x);
    y0 = Math.min(y0, p.y);
    x1 = Math.max(x1, p.x);
    y1 = Math.max(y1, p.y);
  }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/** A board rectangle in screen pixels under a viewport (pan x/y in pixels, zoom as a factor). */
export function boardToScreen(rect: Rect, vp: Viewport): Box {
  return { x: rect.x * vp.zoom + vp.x, y: rect.y * vp.zoom + vp.y, w: rect.w * vp.zoom, h: rect.h * vp.zoom };
}

/** The item's rectangle: connectors use the bounding box of their path. */
export function itemRect(item: SwarmItem): Rect {
  return item.path && item.path.length > 0 ? bboxOfPoints(item.path) : item.rect;
}

/**
 * Affine map from the screen at build time to the screen now: a point drawn at build time
 * lands on the same board point after a pan or zoom.
 */
export function drawTransform(built: Viewport, now: Viewport): { scale: number; tx: number; ty: number } {
  const scale = now.zoom / built.zoom;
  return { scale, tx: now.x - scale * built.x, ty: now.y - scale * built.y };
}

/** The part of a layer's planned reveal that is done, 0 to 1. Text is typed over its whole time; other nodes once outlined. */
export function revealFraction(p: PlannedLayer, time: number): number {
  const end = p.layer.kind === 'text' ? p.end : p.revealAt;
  if (time <= p.start) return 0;
  if (time >= end) return 1;
  return (time - p.start) / Math.max(end - p.start, 1e-3);
}

/** A clip-path that shows the first `fraction` of an element, from the right for right-to-left text. */
export function clipFor(fraction: number, fromRight: boolean): string {
  if (fraction >= 1) return '';
  const hidden = ((1 - fraction) * 100).toFixed(2);
  return fromRight ? `inset(0 0 0 ${hidden}%)` : `inset(0 ${hidden}% 0 0)`;
}

/** The planner's input for one batch, in build-time screen pixels. Pure, so it can be tested. */
export function planBatch(
  items: SwarmItem[],
  vp: Viewport,
  view: { w: number; h: number },
  opts: SwarmBuildOptions & { cap: number; rtl: boolean },
): Plan {
  const layers: Layer[] = items.map((item) => {
    const kind = KIND_TO_LAYER[item.kind];
    const box = boardToScreen(itemRect(item), vp);
    return {
      // The planner never reads the element; the reveal finds nodes by id.
      element: null as unknown as StyledElement,
      kind,
      box,
      frame: box,
      chars: kind === 'text' ? (item.chars ?? 24) : 0,
      rtl: item.rtl ?? opts.rtl,
    };
  });
  return buildPlan(layers, view, {
    cursors: opts.cursors ?? cursorCountFor(items.length, opts.cap),
    colors: opts.colors,
    targetSeconds: opts.durationMs !== undefined ? opts.durationMs / 1000 : undefined,
  });
}

const defaultClock: SwarmClock = {
  now: () => (typeof performance !== 'undefined' ? performance.now() : Date.now()),
  schedule: (cb) =>
    typeof requestAnimationFrame === 'function'
      ? requestAnimationFrame(() => cb())
      : (setTimeout(cb, 16) as unknown as number),
  cancel: (handle) =>
    typeof cancelAnimationFrame === 'function'
      ? cancelAnimationFrame(handle)
      : clearTimeout(handle as unknown as ReturnType<typeof setTimeout>),
};

interface ActiveRun {
  plan: Plan;
  ids: string[];
  rects: Rect[];
  rtl: boolean;
  built: Viewport;
  view: { w: number; h: number };
  speed: number;
  time: number;
  last: number;
  handle: number | null;
  finished: boolean;
}

export class CursorSwarmController {
  // Getters, not elements: the board is rendered only after the home and onboarding screens,
  // so the elements do not exist yet when the controller is attached. Each read asks for the current one.
  private getCanvas: () => HTMLCanvasElement | null = () => null;
  private getContainer: () => HTMLElement | null = () => null;
  private getViewport: () => Viewport = () => ({ x: 0, y: 0, zoom: 1 });
  private run: ActiveRun | null = null;
  private nodeEls = new Map<string, HTMLElement>();
  /** Node id -> the clip-path written by this controller (only nodes it is masking). */
  private masked = new Map<string, string>();

  constructor(private clock: SwarmClock = defaultClock) {}

  /** Connect the overlay canvas, the board container and the viewport reader (all read lazily). */
  attach(
    getCanvas: () => HTMLCanvasElement | null,
    getContainer: () => HTMLElement | null,
    getViewport: () => Viewport,
  ): void {
    this.getCanvas = getCanvas;
    this.getContainer = getContainer;
    this.getViewport = getViewport;
  }

  dispose(): void {
    this.skip();
  }

  get busy(): boolean {
    return !!this.run && !this.run.finished;
  }

  /** Board rectangles of the blocks being drawn right now. The swarm camera follows these. */
  activeRects(): Rect[] {
    const run = this.run;
    if (!run || run.finished) return [];
    const out: Rect[] = [];
    run.plan.layers.forEach((planned, i) => {
      const rect = run.rects[i];
      if (rect && planned.start <= run.time && run.time < planned.end) out.push(rect);
    });
    return out;
  }

  /** Build a batch. The nodes must already be in the board state; the swarm only masks them while it runs. */
  build(items: SwarmItem[], opts: SwarmBuildOptions = {}): SwarmRun {
    this.skip();
    if (items.length === 0 || prefersReducedMotion()) return { finished: true, skip: () => undefined };

    const built = this.getViewport();
    const view = this.canvasSize();
    const plan = planBatch(items, built, view, {
      ...opts,
      cap: deviceCursorCap(),
      rtl: typeof document !== 'undefined' && document.documentElement.dir === 'rtl',
    });
    const run: ActiveRun = {
      plan,
      ids: items.map((item) => item.id),
      rects: items.map((item) => item.rect),
      rtl: typeof document !== 'undefined' && document.documentElement.dir === 'rtl',
      built,
      view,
      speed: opts.speed && opts.speed > 0 ? opts.speed : 1,
      time: 0,
      last: this.clock.now(),
      handle: null,
      finished: false,
    };
    this.run = run;
    this.paint(run);
    run.handle = this.clock.schedule(() => this.tick(run));
    return {
      get finished() {
        return run.finished;
      },
      skip: () => this.finish(run),
    };
  }

  /** Finish now: clears masks and cursors. The board is already in its final state. */
  skip(): void {
    if (this.run) this.finish(this.run);
    this.clearMasks();
    this.clearCanvas();
  }

  private canvasSize(): { w: number; h: number } {
    const canvas = this.getCanvas();
    const container = this.getContainer();
    const w = canvas?.clientWidth || container?.clientWidth || FALLBACK_VIEW.w;
    const h = canvas?.clientHeight || container?.clientHeight || FALLBACK_VIEW.h;
    return { w, h };
  }

  private tick(run: ActiveRun): void {
    run.handle = null;
    if (run.finished) return;
    const now = this.clock.now();
    // Clamp the step: a paused tab resumes where it stopped instead of jumping ahead.
    const seconds = Math.min(Math.max((now - run.last) / 1000, 0), 0.1);
    run.last = now;
    run.time += seconds * run.speed;
    this.paint(run);
    if (run.time >= run.plan.duration) {
      this.finish(run);
      return;
    }
    run.handle = this.clock.schedule(() => this.tick(run));
  }

  private finish(run: ActiveRun): void {
    if (run.finished) return;
    run.finished = true;
    if (run.handle !== null) this.clock.cancel(run.handle);
    run.handle = null;
    if (this.run === run) this.run = null;
    this.clearMasks();
    this.clearCanvas();
  }

  private paint(run: ActiveRun): void {
    run.plan.layers.forEach((planned, i) => {
      const id = run.ids[i];
      if (id === undefined) return;
      const fraction = revealFraction(planned, run.time);
      if (fraction >= 1) this.clearReveal(id);
      else this.setReveal(id, clipFor(fraction, planned.layer.kind === 'text' && run.rtl));
    });
    this.drawCursors(run);
  }

  private drawCursors(run: ActiveRun): void {
    const canvas = this.getCanvas();
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const t = drawTransform(run.built, this.getViewport());
    ctx.setTransform(dpr * t.scale, 0, 0, dpr * t.scale, dpr * t.tx, dpr * t.ty);
    drawFrame(ctx, run.plan, run.time, 0, run.view, DEFAULT_CURSOR);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  private clearCanvas(): void {
    const canvas = this.getCanvas();
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  }

  private clearMasks(): void {
    for (const id of [...this.masked.keys()]) this.clearReveal(id);
  }

  private nodeEl(id: string): HTMLElement | null {
    const cached = this.nodeEls.get(id);
    if (cached && cached.isConnected) return cached;
    const container = this.getContainer();
    if (!container) return null;
    const el = container.querySelector<HTMLElement>(`.react-flow__node[data-id="${id.replace(/["\\]/g, '\\$&')}"]`);
    if (el) this.nodeEls.set(id, el);
    return el;
  }

  private setReveal(id: string, clip: string): void {
    if (this.masked.get(id) === clip) return;
    const el = this.nodeEl(id);
    if (!el) return;
    el.style.clipPath = clip;
    this.masked.set(id, clip);
  }

  private clearReveal(id: string): void {
    if (!this.masked.has(id)) return;
    const el = this.nodeEl(id);
    if (el) el.style.clipPath = '';
    this.masked.delete(id);
    if (!el) this.nodeEls.delete(id);
  }
}
