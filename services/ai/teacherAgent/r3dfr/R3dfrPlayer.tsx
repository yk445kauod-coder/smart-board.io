import React, { useEffect, useRef, useState } from 'react';
import { TierId, chooseTier } from '../model3d/lod';
import { scrubFrame } from '../model3d/playback';
import type { R3dfrSpec } from './frames';
import { R3dfrAtlas, loadR3dfr } from './loader';

/** Turntable speed when auto-spin is on. */
const SPIN_FPS = 24;
/** Pixels of horizontal drag that move the object by one frame. */
const PX_PER_FRAME = 8;

export interface R3dfrPlayerProps {
  spec: R3dfrSpec;
  spin?: boolean;
  title: string;
  /** Shows the flat element again. */
  onFlat?: () => void;
}

type NavWithMemory = Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };

export function R3dfrPlayer({ spec, spin = false, title, onFlat }: R3dfrPlayerProps) {
  const [tierId] = useState<TierId>(() => {
    const nav = typeof navigator !== 'undefined' ? (navigator as NavWithMemory) : undefined;
    return chooseTier({ cores: nav?.hardwareConcurrency, memoryGB: nav?.deviceMemory, saveData: nav?.connection?.saveData }).id;
  });
  const specKey = JSON.stringify(spec);
  const [atlas, setAtlas] = useState<R3dfrAtlas | null>(null);
  const [progress, setProgress] = useState(0);
  const [failed, setFailed] = useState(false);
  const [autoSpin, setAutoSpin] = useState(spin);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const atlasRef = useRef<R3dfrAtlas | null>(null);
  const indexRef = useRef(0);
  const dragRef = useRef<{ x: number } | null>(null);
  const hoverRef = useRef(false);

  const draw = (a: R3dfrAtlas, i: number) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const sx = (i % a.cols) * a.width;
    const sy = Math.floor(i / a.cols) * a.height;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(a.bitmap, sx, sy, a.width, a.height, 0, 0, canvas.width, canvas.height);
  };

  useEffect(() => {
    let alive = true;
    setAtlas(null);
    setFailed(false);
    setProgress(0);
    loadR3dfr(spec, tierId, (p) => alive && setProgress(p))
      .then((a) => {
        if (!alive) return;
        atlasRef.current = a;
        setAtlas(a);
      })
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
    // The spec is compared by its JSON text, so a new object with the same content does not reload.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [specKey, tierId]);

  useEffect(() => {
    if (atlas) draw(atlas, indexRef.current);
  }, [atlas]);

  // Auto-spin: one turn every 24 frames, paused while the reader hovers or drags.
  useEffect(() => {
    if (!atlas || !autoSpin) return;
    const stepMs = 1000 / SPIN_FPS;
    let acc = 0;
    let last = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      acc += Math.min(250, now - last);
      last = now;
      if (!dragRef.current && !hoverRef.current && !document.hidden) {
        while (acc >= stepMs) {
          acc -= stepMs;
          indexRef.current = (indexRef.current + 1) % atlas.n;
          draw(atlas, indexRef.current);
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [atlas, autoSpin]);

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture?.(e.pointerId);
    dragRef.current = { x: e.clientX };
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const a = atlasRef.current;
    if (!a) return;
    if (dragRef.current) {
      const dx = e.clientX - dragRef.current.x;
      dragRef.current.x = e.clientX;
      indexRef.current = scrubFrame(indexRef.current, dx, PX_PER_FRAME, a.n);
      draw(a, indexRef.current);
      return;
    }
    // Hover to rotate: the pointer's place across the object picks the angle.
    const r = e.currentTarget.getBoundingClientRect();
    const t = (e.clientX - r.left) / Math.max(1, r.width);
    const i = Math.min(a.n - 1, Math.max(0, Math.floor(t * a.n)));
    if (i !== indexRef.current) {
      indexRef.current = i;
      draw(a, i);
    }
  };

  const onPointerUp = () => {
    dragRef.current = null;
  };

  return (
    <div dir="rtl" className="nodrag flex h-full w-full flex-col overflow-hidden rounded-2xl" style={{ background: 'radial-gradient(ellipse at 50% 35%, #ffffff 0%, #eef3f2 62%, #dde6e3 100%)' }}>
      <div className="relative min-h-0 flex-1" style={{ touchAction: 'none' }}>
        {!atlas && !failed && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3" aria-busy="true">
            <div className="h-2 w-2/3 overflow-hidden rounded bg-slate-200">
              <div className="h-full bg-teal-600 transition-all" style={{ width: `${Math.round(progress * 100)}%` }} />
            </div>
            <span className="text-sm text-slate-500">جاري تجهيز الشكل ثلاثي الأبعاد...</span>
          </div>
        )}
        {failed && <div className="absolute inset-0 flex items-center justify-center text-sm text-slate-500">تعذر تجهيز الشكل ثلاثي الأبعاد</div>}
        <canvas
          ref={canvasRef}
          width={atlas?.width ?? 256}
          height={atlas?.height ?? 256}
          className="h-full w-full select-none"
          role="img"
          aria-label={title}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onPointerEnter={() => (hoverRef.current = true)}
          onPointerLeave={() => {
            hoverRef.current = false;
            dragRef.current = null;
          }}
        />
      </div>
      <div className="flex items-center justify-between gap-2 border-t border-slate-200 bg-white/80 px-3 py-1.5 text-sm">
        <button type="button" className="rounded-lg px-2 py-1 font-semibold text-teal-700 hover:bg-teal-50" aria-pressed={autoSpin} onClick={() => setAutoSpin((v) => !v)}>
          {autoSpin ? 'إيقاف الدوران' : 'دوران تلقائي'}
        </button>
        {onFlat && (
          <button type="button" className="rounded-lg px-2 py-1 font-semibold text-slate-700 hover:bg-slate-100" onClick={onFlat}>
            عرض مسطح
          </button>
        )}
      </div>
    </div>
  );
}
