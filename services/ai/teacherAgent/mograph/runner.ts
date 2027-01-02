/**
 * Runs motion requests on the board. Overlay motions animate existing board
 * nodes (transform, opacity, clip or stroke only). Stage motions draw a preset
 * over the board in a transparent layer that never takes pointer events.
 *
 * Only one batch runs at a time: a new batch stops the one still playing.
 * Stage layers pause while the board is off-screen, and nothing runs under
 * reduced motion except a stage that jumps straight to its final frame.
 */

import { planMotion, type MotionRequest } from './motion';
import { mountScene, type SceneHandle } from './scene';

const MAX_REQUESTS = 4;
const STAGE_HOLD_MS = 1500;

export interface PlayOptions {
  reducedMotion?: boolean;
}

let stopActive: (() => void) | null = null;

const prefersReducedMotion = (): boolean =>
  typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Play a batch of motion requests over a board element. Returns a function that stops them. */
export function playMotions(requests: MotionRequest[], board: HTMLElement, opts: PlayOptions = {}): () => void {
  stopActive?.();
  const reduced = opts.reducedMotion ?? prefersReducedMotion();
  const handles: SceneHandle[] = [];
  const hosts: HTMLElement[] = [];
  const timers: number[] = [];
  const stages: SceneHandle[] = [];
  let observer: IntersectionObserver | null = null;
  let stopped = false;

  const stop = (): void => {
    if (stopped) return;
    stopped = true;
    timers.forEach((t) => window.clearTimeout(t));
    observer?.disconnect();
    handles.forEach((h) => h.destroy());
    hosts.forEach((h) => h.remove());
    if (stopActive === stop) stopActive = null;
  };
  stopActive = stop;

  for (const req of requests.slice(0, MAX_REQUESTS)) {
    const plan = planMotion(req);
    if (plan.mode === 'none') continue;

    if (plan.mode === 'overlay') {
      // Reduced motion: the board already shows its final state, so nothing moves.
      if (reduced) continue;
      const handle = mountScene(board, plan.spec, { overlay: true, overlayRoot: board, autoplay: true, reducedMotion: false });
      handles.push(handle);
      timers.push(window.setTimeout(() => handle.destroy(), plan.spec.duration + 200));
      continue;
    }

    const host = document.createElement('div');
    host.setAttribute('data-mograph-stage', '');
    host.setAttribute('aria-hidden', 'true');
    host.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:40;overflow:hidden;contain:layout paint;';
    board.appendChild(host);
    hosts.push(host);
    const handle = mountScene(host, plan.spec, { autoplay: !reduced, reducedMotion: reduced });
    handles.push(handle);
    if (!reduced && typeof IntersectionObserver !== 'undefined') {
      stages.push(handle);
      observer ??= new IntersectionObserver((entries) => {
        const visible = entries.some((e) => e.isIntersecting);
        stages.forEach((s) => (visible ? s.play() : s.pause()));
      });
      observer.observe(board);
    }
    timers.push(window.setTimeout(() => {
      handle.destroy();
      host.remove();
    }, (reduced ? STAGE_HOLD_MS : plan.spec.duration) + 400));
  }

  if (handles.length === 0) {
    stopActive = null;
    return () => undefined;
  }
  return stop;
}
