/**
 * Imperative DOM helpers for the teacher's pointer, the spotlight dim, the highlight pulse and
 * the entrance classes. They only add classes and one overlay element to the board, so React
 * state and the board data are untouched.
 */
import type { Viewport } from '../camera';
import { entranceFor } from './entrance';

const POINTER_CLASS = 'sb-teacher-pointer';

export function ensurePointer(root: HTMLElement): HTMLElement {
  let el = root.querySelector<HTMLElement>(`:scope > .${POINTER_CLASS}`);
  if (!el) {
    el = document.createElement('div');
    el.className = POINTER_CLASS;
    el.setAttribute('aria-hidden', 'true');
    root.appendChild(el);
  }
  return el;
}

/** Glide the pointer to a board point, as it is seen under the given view. */
export function movePointer(root: HTMLElement, point: { x: number; y: number }, view: Viewport, ms: number): void {
  const el = ensurePointer(root);
  const x = point.x * view.zoom + view.x;
  const y = point.y * view.zoom + view.y;
  el.style.transitionDuration = `${Math.max(0, ms)}ms`;
  el.style.transform = `translate(${x}px, ${y}px)`;
  el.classList.add('is-on');
}

export function hidePointer(root: HTMLElement): void {
  root.querySelector<HTMLElement>(`:scope > .${POINTER_CLASS}`)?.classList.remove('is-on');
}

const nodeEl = (root: HTMLElement, id: string): HTMLElement | null =>
  root.querySelector<HTMLElement>(`.react-flow__node[data-id="${CSS.escape(id)}"]`);

/** Dim every card except the ones in focus (ids), or clear the spotlight (null). */
export function setSpotlight(root: HTMLElement, ids: string[] | null): void {
  root.classList.toggle('sb-spotlight', !!ids && ids.length > 0);
  root.querySelectorAll('.react-flow__node.sb-focus').forEach((n) => n.classList.remove('sb-focus'));
  ids?.forEach((id) => nodeEl(root, id)?.classList.add('sb-focus'));
}

/** A short highlight ring on one card, then it goes away on its own. */
export function pulseNode(root: HTMLElement, id: string, ms = 1800): void {
  const el = nodeEl(root, id);
  if (!el) return;
  el.classList.add('sb-pulse');
  window.setTimeout(() => el.classList.remove('sb-pulse'), ms);
}

/** Entrance for cards that were just added: text writes on, cards slide, shapes draw, images scale. */
export function markEntrance(root: HTMLElement, items: Array<{ id: string; kind?: string }>): void {
  items.forEach((item, index) => {
    const el = nodeEl(root, item.id);
    if (!el) return;
    const spec = entranceFor(item.kind, index);
    const cls = `sb-enter-${spec.kind}`;
    el.style.setProperty('--sb-enter-delay', `${spec.delayMs}ms`);
    el.style.setProperty('--sb-enter-ms', `${spec.durationMs}ms`);
    el.classList.add(cls);
    const done = (): void => {
      el.classList.remove(cls);
      el.removeEventListener('animationend', done);
    };
    el.addEventListener('animationend', done);
  });
}
