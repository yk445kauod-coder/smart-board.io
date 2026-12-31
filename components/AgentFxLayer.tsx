/**
 * Paints the AI Teacher's effects over the board. It listens to the agentFx bus and adds small
 * DOM elements (spotlight with vignette, pulse ring, highlight sweep, laser trail, labelled
 * pointer, draw-on outline, appear, disappear, shake, check or cross stamp, zoom callout,
 * pen trail). Each one animates with the Web Animations API, transform and opacity only.
 * Nothing here is React state: an effect is one DOM insert and one removal, never a
 * re-render per frame. Reduced motion arrives as still effects from the scheduler.
 */
import React, { useEffect, useRef } from 'react';
import { agentFx, type FxEffect } from '../services/ai/teacherAgent/agentFx';

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

const HOLD_MS: Record<FxEffect['kind'], number> = {
  spotlight: 2200,
  pulse: 1100,
  sweep: 1000,
  laserTrail: 900,
  pointer: 1800,
  drawOn: 1400,
  appear: 900,
  disappear: 900,
  shake: 600,
  stamp: 1100,
  zoomCallout: 2000,
  penTrail: 1400,
};
/** A still effect (reduced motion) stays long enough to be read, then fades. */
const STILL_HOLD_MS = 1600;
const COLORS = { gold: '#f59e0b', blue: '#2563eb', green: '#16a34a', red: '#dc2626', ink: '#0f172a' };
const STYLE_ID = 'agent-fx-style';
const STYLE_TEXT = [
  '.afx{position:fixed;pointer-events:none;box-sizing:border-box;will-change:transform,opacity}',
  '.afx-label{position:absolute;white-space:nowrap;max-width:320px;overflow:hidden;text-overflow:ellipsis;padding:4px 10px;border-radius:999px;color:#fff;font:600 15px/1.3 system-ui,sans-serif}',
  '@media (prefers-reduced-motion: reduce){.afx,.afx *{animation:none!important;transition:none!important}}',
].join('\n');

let lastPoint: { x: number; y: number } | null = null;
let styleInjected = false;

function injectStyle(): void {
  if (styleInjected) return;
  styleInjected = true;
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = STYLE_TEXT;
  document.head.appendChild(style);
}

/** Where the effect's element (or board rectangle) is on screen now, or null when it is not shown. */
function boxOf(effect: FxEffect): Box | null {
  if (effect.target) {
    const node = document.querySelector<HTMLElement>(`.react-flow__node[data-id="${CSS.escape(effect.target)}"]`);
    if (!node) return null;
    const r = node.getBoundingClientRect();
    return r.width > 0 ? { x: r.left, y: r.top, w: r.width, h: r.height } : null;
  }
  if (effect.rect) {
    const board = document.querySelector<HTMLElement>('.react-flow');
    const vp = document.querySelector<HTMLElement>('.react-flow__viewport');
    const m = /translate\((-?[\d.]+)px,\s*(-?[\d.]+)px\)\s*scale\((-?[\d.]+)\)/.exec(vp?.style.transform ?? '');
    if (!board || !m) return null;
    const br = board.getBoundingClientRect();
    const tx = Number(m[1]);
    const ty = Number(m[2]);
    const z = Number(m[3]);
    const r = effect.rect;
    return { x: br.left + tx + r.x * z, y: br.top + ty + r.y * z, w: r.w * z, h: r.h * z };
  }
  return null;
}

function makeFrame(b: Box, pad: number, radius: number, border: string): HTMLDivElement {
  const el = document.createElement('div');
  el.className = 'afx';
  Object.assign(el.style, {
    left: `${b.x - pad}px`,
    top: `${b.y - pad}px`,
    width: `${b.w + pad * 2}px`,
    height: `${b.h + pad * 2}px`,
    borderRadius: `${radius}px`,
    border,
  });
  return el;
}

function makeLabel(text: string | undefined, color: string, pos: Record<string, string>): HTMLDivElement | null {
  if (!text) return null;
  const el = document.createElement('div');
  el.className = 'afx-label';
  el.dir = 'auto';
  el.textContent = text;
  el.style.background = color;
  Object.assign(el.style, pos);
  return el;
}

/** Fade in, hold, fade out. Transform keyframes are optional extras for the first and last frame. */
function fade(from: Record<string, string | number> = {}, to: Record<string, string | number> = {}): Keyframe[] {
  return [
    { ...from, opacity: 0, offset: 0 },
    { ...to, opacity: 1, offset: 0.12 },
    { ...to, opacity: 1, offset: 0.8 },
    { ...to, opacity: 0, offset: 1 },
  ];
}

function play(layer: HTMLElement, el: HTMLElement, frames: Keyframe[], hold: number, iterations = 1): void {
  layer.appendChild(el);
  const anim = el.animate(frames, { duration: hold, iterations, easing: 'ease-in-out', fill: 'both' });
  const done = (): void => el.remove();
  anim.onfinish = done;
  anim.oncancel = done;
  window.setTimeout(done, hold * iterations + 400);
}

/** Paints one effect into the layer. Unknown or off-screen targets are skipped silently. */
export function paintEffect(layer: HTMLElement, effect: FxEffect): void {
  const hold = effect.ms === 0 ? STILL_HOLD_MS : (effect.ms ?? HOLD_MS[effect.kind]);
  const bad = effect.tone === 'bad';
  switch (effect.kind) {
    case 'spotlight': {
      const b = boxOf(effect);
      if (!b) return;
      const el = makeFrame(b, 10, 18, `3px solid ${COLORS.gold}`);
      el.style.boxShadow = '0 0 0 100vmax rgba(15,23,42,0.55)';
      const tag = makeLabel(effect.label, COLORS.ink, { top: '-38px', right: '0' });
      if (tag) el.appendChild(tag);
      play(layer, el, fade(), hold);
      return;
    }
    case 'pulse': {
      const b = boxOf(effect);
      if (!b) return;
      const el = makeFrame(b, 8, 18, `4px solid ${COLORS.blue}`);
      play(layer, el, [{ transform: 'scale(0.94)', opacity: 0.95 }, { transform: 'scale(1.14)', opacity: 0 }], Math.round(hold / 2), 2);
      return;
    }
    case 'sweep': {
      const b = boxOf(effect);
      if (!b) return;
      const el = makeFrame(b, 0, 14, '1px solid rgba(245,158,11,0.5)');
      el.style.overflow = 'hidden';
      const band = document.createElement('div');
      Object.assign(band.style, {
        position: 'absolute',
        top: '0',
        bottom: '0',
        left: '0',
        width: '40%',
        background: 'linear-gradient(90deg, rgba(250,204,21,0), rgba(250,204,21,0.6), rgba(250,204,21,0))',
      });
      el.appendChild(band);
      play(layer, el, fade(), hold);
      band.animate([{ transform: 'translateX(-100%)' }, { transform: 'translateX(260%)' }], { duration: hold, easing: 'ease-in-out', fill: 'both' });
      return;
    }
    case 'laserTrail': {
      const b = boxOf(effect);
      if (!b) return;
      const to = { x: b.x + b.w / 2, y: b.y + b.h / 2 };
      const from = lastPoint ?? { x: 48, y: window.innerHeight - 160 };
      lastPoint = to;
      const dx = to.x - from.x;
      const dy = to.y - from.y;
      const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
      const el = document.createElement('div');
      el.className = 'afx';
      Object.assign(el.style, {
        left: `${from.x}px`,
        top: `${from.y}px`,
        width: `${Math.hypot(dx, dy)}px`,
        height: '4px',
        marginTop: '-2px',
        borderRadius: '4px',
        background: 'linear-gradient(90deg, rgba(239,68,68,0.1), #ef4444)',
        boxShadow: '0 0 10px rgba(239,68,68,0.6)',
        transformOrigin: '0 50%',
      });
      play(layer, el, [
        { transform: `rotate(${angle}deg) scaleX(0)`, opacity: 1 },
        { transform: `rotate(${angle}deg) scaleX(1)`, opacity: 1, offset: 0.6 },
        { transform: `rotate(${angle}deg) scaleX(1)`, opacity: 0 },
      ], hold);
      return;
    }
    case 'pointer': {
      const b = boxOf(effect);
      if (!b) return;
      const el = makeFrame(b, 4, 10, `2px solid ${COLORS.gold}`);
      const tag = makeLabel(effect.label, COLORS.gold, { top: '-38px', right: '0' });
      if (tag) el.appendChild(tag);
      play(layer, el, fade({ transform: 'scale(0.7)' }, { transform: 'scale(1)' }), hold);
      return;
    }
    case 'drawOn':
    case 'penTrail': {
      const b = boxOf(effect);
      if (!b) return;
      const pad = 8;
      const frame = makeFrame(b, pad, 0, 'none');
      const ns = 'http://www.w3.org/2000/svg';
      const svg = document.createElementNS(ns, 'svg');
      const w = b.w + pad * 2;
      const h = b.h + pad * 2;
      svg.setAttribute('width', String(w));
      svg.setAttribute('height', String(h));
      svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
      const shape = document.createElementNS(ns, 'rect');
      const stroke = effect.kind === 'penTrail' ? COLORS.ink : COLORS.blue;
      shape.setAttribute('x', '4');
      shape.setAttribute('y', '4');
      shape.setAttribute('width', String(Math.max(1, w - 8)));
      shape.setAttribute('height', String(Math.max(1, h - 8)));
      shape.setAttribute('rx', '14');
      shape.setAttribute('pathLength', '1');
      shape.setAttribute('fill', 'none');
      shape.setAttribute('stroke', stroke);
      shape.setAttribute('stroke-width', effect.kind === 'penTrail' ? '6' : '4');
      shape.setAttribute('stroke-linecap', 'round');
      shape.setAttribute('stroke-dasharray', '1 1');
      svg.appendChild(shape);
      frame.appendChild(svg);
      shape.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: Math.round(hold * 0.5), easing: 'ease-out', fill: 'both' });
      play(layer, frame, fade(), hold);
      return;
    }
    case 'appear': {
      const b = boxOf(effect);
      if (!b) return;
      const el = makeFrame(b, 6, 12, `3px solid ${COLORS.green}`);
      play(layer, el, [
        { opacity: 0, transform: 'scale(0.96)', offset: 0 },
        { opacity: 1, transform: 'scale(1)', offset: 0.2 },
        { opacity: 1, offset: 0.8 },
        { opacity: 0, offset: 1 },
      ], hold);
      return;
    }
    case 'disappear': {
      const b = boxOf(effect);
      if (!b) return;
      const el = makeFrame(b, 6, 12, `2px dashed ${COLORS.red}`);
      play(layer, el, [{ opacity: 0.95 }, { opacity: 0, transform: 'scale(0.98)' }], hold);
      return;
    }
    case 'shake': {
      const b = boxOf(effect);
      if (!b) return;
      const el = makeFrame(b, 6, 12, `3px solid ${bad ? COLORS.red : COLORS.gold}`);
      play(layer, el, [
        { transform: 'translateX(0)', opacity: 1 },
        { transform: 'translateX(-8px)' },
        { transform: 'translateX(8px)' },
        { transform: 'translateX(-5px)' },
        { transform: 'translateX(0)', opacity: 1 },
        { opacity: 0 },
      ], hold);
      return;
    }
    case 'stamp': {
      const b = boxOf(effect);
      if (!b) return;
      const el = document.createElement('div');
      el.className = 'afx';
      const size = 64;
      const color = bad ? COLORS.red : COLORS.green;
      Object.assign(el.style, {
        left: `${b.x + b.w - size / 2}px`,
        top: `${b.y - size / 2}px`,
        width: `${size}px`,
        height: `${size}px`,
        borderRadius: '50%',
        border: `6px solid ${color}`,
        color,
        background: 'rgba(255,255,255,0.92)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        font: '700 36px/1 system-ui, sans-serif',
        boxShadow: '0 4px 14px rgba(0,0,0,0.2)',
      });
      el.textContent = bad ? '✗' : '✓';
      play(layer, el, [
        { opacity: 0, transform: 'scale(2.2) rotate(-12deg)', offset: 0 },
        { opacity: 1, transform: 'scale(1) rotate(-6deg)', offset: 0.3 },
        { opacity: 1, offset: 0.8 },
        { opacity: 0, offset: 1 },
      ], hold);
      return;
    }
    case 'zoomCallout': {
      const b = boxOf(effect);
      if (!b) return;
      const el = makeFrame(b, 14, 16, `2px dashed ${COLORS.blue}`);
      const tag = makeLabel(effect.label, COLORS.blue, { bottom: '-42px', left: '0' });
      if (tag) el.appendChild(tag);
      play(layer, el, fade({ transform: 'scale(0.9)' }, { transform: 'scale(1)' }), hold);
      return;
    }
    default:
      return;
  }
}

/** The effects layer. It subscribes to the bus once and paints into its own node; it renders nothing else. */
export const AgentFxLayer: React.FC = () => {
  const layerRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const layer = layerRef.current;
    if (!layer) return undefined;
    injectStyle();
    const unsubscribe = agentFx.subscribe((effect) => {
      try {
        paintEffect(layer, effect);
      } catch {
        // A bad effect must never break the board.
      }
    });
    return () => {
      unsubscribe();
      layer.replaceChildren();
      lastPoint = null;
    };
  }, []);
  return <div ref={layerRef} aria-hidden="true" style={{ position: 'fixed', inset: 0, pointerEvents: 'none', zIndex: 60 }} />;
};

/** "Back to the agent" chip. It shows only after the member pans the board by hand. */
export const AgentReturnChip: React.FC<{ visible: boolean; label: string; onReturn: () => void }> = ({ visible, label, onReturn }) => {
  if (!visible) return null;
  return (
    <button
      type="button"
      onClick={onReturn}
      style={{
        position: 'fixed',
        bottom: 140,
        left: '50%',
        transform: 'translateX(-50%)',
        zIndex: 61,
        background: COLORS.ink,
        color: '#fff',
        borderRadius: 999,
        padding: '8px 18px',
        border: 'none',
        fontSize: 15,
        fontWeight: 600,
        boxShadow: '0 6px 20px rgba(0,0,0,0.25)',
        cursor: 'pointer',
      }}
    >
      {label}
    </button>
  );
};
