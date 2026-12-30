/**
 * Browser side of the swarm: reveal masks on the React Flow nodes, the overlay canvas, and
 * the requestAnimationFrame loop. The maths lives in geometry.ts and engine.ts.
 * Nothing here touches React state, so the board never re-renders while cursors fly.
 */
import { type Point, type Rect, type RevealDir, type SwarmKind } from './geometry';
import { type CursorDraw, type SwarmItem, type SwarmOptions, type SwarmRun, startSwarm } from './engine';

export interface Viewport {
  x: number;
  y: number;
  zoom: number;
}

export interface SwarmBuildOptions {
  /** Board-space origin of the cursors. Defaults to the right edge of the visible board. */
  origin?: Point;
  speed?: number;
  seed?: number;
}

const CURSOR_PX = 22;
const CAP_LIGHT = 20;
const CAP_DESKTOP = 40;

/** Device-capped cursor count: low-end machines get 20, others 40. */
export function deviceCursorCap(): number {
  const cores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency : undefined;
  return cores !== undefined && cores <= 4 ? CAP_LIGHT : CAP_DESKTOP;
}

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function drawArrow(ctx: CanvasRenderingContext2D, x: number, y: number, color: string, alpha: number): void {
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x, y + CURSOR_PX);
  ctx.lineTo(x + CURSOR_PX * 0.28, y + CURSOR_PX * 0.76);
  ctx.lineTo(x + CURSOR_PX * 0.48, y + CURSOR_PX * 1.05);
  ctx.lineTo(x + CURSOR_PX * 0.62, y + CURSOR_PX * 0.97);
  ctx.lineTo(x + CURSOR_PX * 0.42, y + CURSOR_PX * 0.7);
  ctx.lineTo(x + CURSOR_PX * 0.8, y + CURSOR_PX * 0.7);
  ctx.closePath();
  // Soft glow in the cursor's own colour, so the swarm still reads on a compressed video.
  ctx.shadowColor = color;
  ctx.shadowBlur = 10;
  ctx.fillStyle = color;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(255,255,255,0.95)';
  ctx.stroke();
  ctx.globalAlpha = 1;
}

export class CursorSwarmController {
  // Getters, not elements: the board is rendered only after the home and onboarding screens,
  // so the elements do not exist yet when the controller is attached. Each read asks for the current one.
  private getCanvas: () => HTMLCanvasElement | null = () => null;
  private getContainer: () => HTMLElement | null = () => null;
  private getViewport: () => Viewport = () => ({ x: 0, y: 0, zoom: 1 });
  private run: SwarmRun | null = null;
  private rafHandle: number | null = null;
  private nodeEls = new Map<string, HTMLElement>();
  private masked = new Set<string>();
  private visibilityBound = false;

  /** Connect the overlay canvas, the board container and the viewport reader (all read lazily). */
  attach(
    getCanvas: () => HTMLCanvasElement | null,
    getContainer: () => HTMLElement | null,
    getViewport: () => Viewport,
  ): void {
    this.getCanvas = getCanvas;
    this.getContainer = getContainer;
    this.getViewport = getViewport;
    if (!this.visibilityBound && typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.onVisibility);
      this.visibilityBound = true;
    }
  }

  dispose(): void {
    this.skip();
    if (this.visibilityBound && typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.onVisibility);
      this.visibilityBound = false;
    }
  }

  get busy(): boolean {
    return !!this.run && !this.run.finished;
  }

  /** Build a batch. The nodes must already be in the board state; the swarm only masks them while it runs. */
  build(items: SwarmItem[], opts: SwarmBuildOptions = {}): SwarmRun {
    this.skip();
    const origin = opts.origin ?? this.defaultOrigin();
    const sw: SwarmOptions = {
      origin,
      speed: opts.speed ?? 1,
      seed: opts.seed ?? items.length * 7919 + 17,
      cap: deviceCursorCap(),
      reducedMotion: prefersReducedMotion(),
    };
    const run = startSwarm(items, sw, {
      now: () => (typeof performance !== 'undefined' ? performance.now() : Date.now()),
      schedule: (cb) => this.schedule(cb),
      cancel: (h) => this.cancelFrame(h),
      reveal: (id, dir, p) => this.reveal(id, dir, p),
      clearReveal: (id) => this.clearReveal(id),
      draw: (cursors) => this.draw(cursors),
      done: () => this.nodeEls.clear(),
    });
    this.run = run;
    return run;
  }

  /** Finish now: clears masks and cursors. The board is already in its final state. */
  skip(): void {
    const run = this.run;
    this.run = null;
    if (run && !run.finished) run.skip();
    this.masked.forEach((id) => this.clearReveal(id));
    this.masked.clear();
    this.draw([]);
  }

  private defaultOrigin(): Point {
    const vp = this.getViewport();
    const container = this.getContainer();
    const w = container?.clientWidth ?? 800;
    const h = container?.clientHeight ?? 600;
    const sx = w - 40;
    const sy = h * 0.5;
    return { x: (sx - vp.x) / vp.zoom, y: (sy - vp.y) / vp.zoom };
  }

  private schedule(cb: () => void): number {
    if (typeof requestAnimationFrame === 'undefined') return setTimeout(cb, 16) as unknown as number;
    return requestAnimationFrame(() => {
      this.rafHandle = null;
      cb();
    });
  }

  private cancelFrame(h: number): void {
    if (typeof cancelAnimationFrame === 'undefined') clearTimeout(h);
    else cancelAnimationFrame(h);
  }

  /** Tab hidden: the browser stops frames by itself and the engine clamps the next step, so nothing jumps. */
  private onVisibility = (): void => {
    if (typeof document !== 'undefined' && document.hidden) return;
    this.draw([]);
  };

  private nodeEl(id: string): HTMLElement | null {
    const cached = this.nodeEls.get(id);
    if (cached && cached.isConnected) return cached;
    const container = this.getContainer();
    if (!container) return null;
    const el = container.querySelector<HTMLElement>(`.react-flow__node[data-id="${CSS.escape(id)}"]`);
    if (el) this.nodeEls.set(id, el);
    return el;
  }

  private reveal(id: string, dir: RevealDir, p: number): void {
    const el = this.nodeEl(id);
    if (!el) return;
    this.masked.add(id);
    const hidden = (1 - p) * 100;
    el.style.clipPath = dir === 'down' ? `inset(0 0 ${hidden}% 0)` : `inset(0 ${hidden}% 0 0)`;
  }

  private clearReveal(id: string): void {
    const el = this.nodeEl(id);
    if (el) el.style.clipPath = '';
    this.masked.delete(id);
  }

  private draw(cursors: CursorDraw[]): void {
    const canvas = this.getCanvas();
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    if (cursors.length === 0) return;
    const vp = this.getViewport();
    for (const c of cursors) {
      drawArrow(ctx, c.x * vp.zoom + vp.x, c.y * vp.zoom + vp.y, c.color, c.alpha);
    }
  }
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
