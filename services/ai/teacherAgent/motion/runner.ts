/**
 * Runs a shot list on the board: each shot is an eased tween (frame by frame, so the easing is
 * exact), the teacher's pointer glides to the focus, and the run can resume from a point in time.
 * Only the view moves here; board data is never touched.
 */
import type { Viewport } from '../camera';
import type { AgentBoard } from '../executor';
import type { EaseName } from './easing';
import { runTween } from './tween';
import { tourDuration, type Shot } from './shots';

/** The pointer never glides faster than this (board move time is used when it is longer). */
export const POINTER_MS = 600;

export interface RunOptions {
  /** Playback speed (0.75, 1 or 1.5). Scales every time, not the easing. */
  speed: number;
  /** Start this many tour-milliseconds into the list (at speed 1). */
  fromMs?: number;
  /** The view right now (a tween always starts from where the board really is). */
  read: () => Viewport;
  apply: (view: Viewport) => void;
  pointer: (focus: { x: number; y: number }, view: Viewport, ms: number) => void;
  pointerOff?: () => void;
  /** True while the member moves the board by hand: that shot is skipped. */
  isBlocked: () => boolean;
  /** Called when a shot starts (index into the list). */
  onShot?: (index: number) => void;
  onEnd?: () => void;
}

/** Start the shot list. Returns a cancel function. */
export function runShots(shots: Shot[], opts: RunOptions): () => void {
  const speed = opts.speed > 0 ? opts.speed : 1;
  const fromMs = Math.max(0, opts.fromMs ?? 0);
  const timers: number[] = [];
  let cancelTween: (() => void) | null = null;
  let cancelled = false;

  const starts: number[] = [];
  let offset = 0;
  for (const shot of shots) {
    starts.push(offset);
    offset += shot.moveMs + shot.holdMs;
  }
  // Shots that end before the start point are not played: the view jumps to where the tour would be.
  let landed: Viewport | null = null;
  for (let i = 0; i < shots.length; i += 1) {
    if (starts[i] + shots[i].moveMs + shots[i].holdMs <= fromMs) landed = shots[i].view;
  }
  if (landed) opts.apply(landed);

  shots.forEach((shot, index) => {
    const end = starts[index] + shot.moveMs + shot.holdMs;
    if (end <= fromMs) return;
    const delay = Math.max(0, starts[index] - fromMs) / speed;
    timers.push(window.setTimeout(() => {
      if (cancelled || opts.isBlocked()) return;
      opts.onShot?.(index);
      if (shot.focus) opts.pointer(shot.focus, shot.view, shot.moveMs > 0 ? Math.max(shot.moveMs, POINTER_MS) / speed : 0);
      else if (shot.kind === 'pullback') opts.pointerOff?.();
      cancelTween = runTween(opts.read(), shot.view, shot.moveMs / speed, shot.ease as EaseName, opts.apply);
    }, delay));
  });
  const total = Math.max(0, tourDuration(shots) - fromMs) / speed;
  timers.push(window.setTimeout(() => { if (!cancelled) opts.onEnd?.(); }, total));

  return () => {
    cancelled = true;
    timers.forEach((t) => window.clearTimeout(t));
    cancelTween?.();
  };
}

export interface BatchInfo {
  /** Cards this batch added to the page, in order (id and kind). */
  fresh: Array<{ id: string; kind?: string }>;
  /** True the first time this page is seen: the camera opens with a wide shot. */
  startsPage: boolean;
}

/** Remembers which cards each page already showed, so only new cards animate in. */
export class BoardTracker {
  private known = new Map<string, Set<string>>();

  /** `present` holds the card ids on the board before this batch (they do not animate again). */
  take(board: AgentBoard, present: Iterable<string> = []): BatchInfo {
    const page = board.pages[board.active];
    if (!page) return { fresh: [], startsPage: false };
    const startsPage = !this.known.has(page.id);
    const seen = this.known.get(page.id) ?? new Set<string>(present);
    const fresh: BatchInfo['fresh'] = [];
    for (const node of page.nodes) {
      if (seen.has(node.id)) continue;
      seen.add(node.id);
      const kind = (node.data as { type?: unknown } | undefined)?.type;
      fresh.push({ id: node.id, kind: typeof kind === 'string' ? kind : undefined });
    }
    this.known.set(page.id, seen);
    return { fresh, startsPage };
  }
}
