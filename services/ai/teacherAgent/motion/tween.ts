/** Frame-by-frame camera tween with real easing (zoom interpolated in log space, so zoom feels even). */
import type { Viewport } from '../camera';
import { EASE_FNS, type EaseName } from './easing';

export function interpolateViewport(a: Viewport, b: Viewport, p: number): Viewport {
  const zoom = Math.exp(Math.log(a.zoom) + (Math.log(b.zoom) - Math.log(a.zoom)) * p);
  return { x: a.x + (b.x - a.x) * p, y: a.y + (b.y - a.y) * p, zoom };
}

/** Runs a tween on requestAnimationFrame. Returns a cancel function. ms 0 applies the end view at once. */
export function runTween(
  from: Viewport,
  to: Viewport,
  ms: number,
  ease: EaseName,
  onFrame: (view: Viewport) => void,
  onDone?: () => void,
): () => void {
  if (ms <= 0 || typeof window === 'undefined' || typeof window.requestAnimationFrame !== 'function') {
    onFrame(to);
    onDone?.();
    return () => undefined;
  }
  let handle = 0;
  let start = 0;
  let cancelled = false;
  const step = (now: number): void => {
    if (cancelled) return;
    if (!start) start = now;
    const t = Math.min(1, (now - start) / ms);
    onFrame(interpolateViewport(from, to, EASE_FNS[ease](t)));
    if (t < 1) handle = window.requestAnimationFrame(step);
    else onDone?.();
  };
  handle = window.requestAnimationFrame(step);
  return () => {
    cancelled = true;
    window.cancelAnimationFrame(handle);
  };
}
