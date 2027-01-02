import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { getModel } from './models';
import { libraryFile, loadLibraryAtlas } from './library/atlas';
import { eduViewerUrl, hasEduViewer } from './library/eduViewer';
import type { ModelEdits } from './library/edits';
import { chooseTier } from './lod';
import { LoadedSequence, loadSequence } from './loader';
import { YawInertia, frameIndexForYaw, pickPart, radiansPerPixel, scrubFrame, shouldAnimate } from './playback';
import { isDoubleTap } from './library/viewerState';

/** The live orbit viewer is its own chunk: it loads only when a library model is opened. */
const LibraryViewer = lazy(() => import('./library/LibraryViewer'));

/** Auto-rotate speed: one full turn every six seconds. */
const AUTO_RAD_PER_MS = (Math.PI * 2) / 6000;
/** Pixels of horizontal drag that move a clip by one frame. */
const PX_PER_CLIP_FRAME = 6;

export interface ModelPlayerProps {
  modelId: string;
  clip?: string;
  labels?: boolean;
  highlight?: string;
  title?: string;
  /** Edits for a library model (modelId "lib:<id>"). Ignored for designed models. */
  libraryEdits?: ModelEdits;
}

type NavWithMemory = Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

/** Plain picture used when the model is unknown or cannot be drawn. */
function FallbackPicture({ title }: { title: string }) {
  return (
    <svg viewBox="0 0 400 300" className="h-full w-full" role="img" aria-label={title}>
      <rect x="0" y="0" width="400" height="300" rx="16" fill="#f1f5f9" />
      <rect x="150" y="90" width="100" height="100" rx="10" fill="#94a3b8" />
      <text x="200" y="240" textAnchor="middle" fontSize="22" fill="#334155">{title}</text>
    </svg>
  );
}

export function ModelPlayer({ modelId, clip, labels = true, highlight, title, libraryEdits }: ModelPlayerProps) {
  const libId = modelId.startsWith('lib:') ? modelId.slice(4) : null;
  const editKey = libraryEdits ? JSON.stringify(libraryEdits) : '';
  const def = libId ? undefined : getModel(modelId);
  const clipId = def?.clips.find((c) => c.id === clip)?.id ?? null;
  const [tier] = useState(() => {
    const nav = typeof navigator !== 'undefined' ? (navigator as NavWithMemory) : undefined;
    return chooseTier({ cores: nav?.hardwareConcurrency, memoryGB: nav?.deviceMemory, saveData: nav?.connection?.saveData });
  });
  const [loaded, setLoaded] = useState<LoadedSequence | null>(null);
  const [progress, setProgress] = useState(0);
  const [failed, setFailed] = useState(false);
  const [hover, setHover] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const indexRef = useRef(0);
  const inertiaRef = useRef(new YawInertia());
  const visibleRef = useRef(true);
  const lastXRef = useRef<number | null>(null);
  const downXRef = useRef(0);
  const downYRef = useRef(0);
  const lastTapRef = useRef(0);
  /** Object URL of the GLB the live viewer shows; null when the viewer is closed. */
  const [viewerUrl, setViewerUrl] = useState<string | null>(null);
  /** Library models and education models can open the live viewer. Other designed models cannot. */
  const canOpen = !!libId || (!!def && hasEduViewer(def.id));
  const openRef = useRef<() => void>(() => undefined);
  const reduced = prefersReducedMotion();

  const draw = useCallback((seq: LoadedSequence, index: number) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const { width, height, cols } = seq.meta;
    const sx = (index % cols) * width;
    const sy = Math.floor(index / cols) * height;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const side = Math.min(canvas.width, canvas.height);
    ctx.drawImage(seq.bitmap, sx, sy, width, height, (canvas.width - side) / 2, (canvas.height - side) / 2, side, side);
  }, []);

  // Load the atlas (memory, disk, or render).
  useEffect(() => {
    if (!def && !libId) return;
    let alive = true;
    setLoaded(null);
    setFailed(false);
    const job = libId
      ? loadLibraryAtlas(libId, libraryEdits)
      : loadSequence({ modelId: def?.id ?? '', clip: clipId, tier: tier.id }, (p) => alive && setProgress(p));
    job
      .then((seq) => alive && setLoaded(seq))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [def, clipId, tier.id, libId, editKey]);

  // Draw the current frame whenever the atlas is ready.
  useEffect(() => {
    if (loaded) draw(loaded, indexRef.current);
  }, [loaded, draw]);

  // Pause off-screen.
  useEffect(() => {
    const el = wrapRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver((entries) => {
      visibleRef.current = entries.some((e) => e.isIntersecting);
    });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const openViewer = () => {
    if (viewerUrl) return;
    const url = libId ? libraryFile(libId) : def ? eduViewerUrl(def.id) : null;
    if (url) setViewerUrl(url);
  };
  openRef.current = openViewer;

  // Free the object URL of an education model's GLB when the viewer closes.
  useEffect(() => {
    if (!viewerUrl || !viewerUrl.startsWith('blob:')) return;
    return () => URL.revokeObjectURL(viewerUrl);
  }, [viewerUrl]);

  // Double click opens the live viewer. Capture phase, so the board's own pane handlers
  // (d3 zoom on double click) cannot swallow the event before it reaches this node.
  useEffect(() => {
    const el = wrapRef.current;
    if (!el || !canOpen) return;
    const open = () => openRef.current();
    el.addEventListener('dblclick', open, true);
    return () => el.removeEventListener('dblclick', open, true);
  }, [canOpen]);

  // Frame loop: auto-rotate or clip playback with frame skipping.
  useEffect(() => {
    if (!loaded || reduced) return;
    const seq = loaded;
    const n = seq.meta.n;
    const stepMs = 1000 / tier.fps;
    let acc = 0;
    let last = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const dt = Math.min(250, now - last);
      last = now;
      if (shouldAnimate({ visible: visibleRef.current, documentHidden: document.hidden, reducedMotion: false, userPaused: false })) {
        const inertia = inertiaRef.current;
        let next = indexRef.current;
        if (clipId) {
          acc += dt;
          if (acc >= stepMs) {
            const steps = Math.floor(acc / stepMs);
            acc -= steps * stepMs;
            next = (next + steps) % n;
          }
        } else {
          inertia.step(dt, AUTO_RAD_PER_MS);
          next = frameIndexForYaw(inertia.yaw, n);
        }
        if (next !== indexRef.current) {
          indexRef.current = next;
          draw(seq, next);
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [loaded, reduced, clipId, tier.fps, draw]);

  const toModelPixels = (clientX: number, clientY: number): [number, number] | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const r = canvas.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return null;
    return [((clientX - r.left) / r.width) * tier.width, ((clientY - r.top) / r.height) * tier.height];
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (!loaded) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    lastXRef.current = e.clientX;
    downXRef.current = e.clientX;
    downYRef.current = e.clientY;
    inertiaRef.current.grab();
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const seq = loaded;
    if (!seq) return;
    const pt = toModelPixels(e.clientX, e.clientY);
    if (lastXRef.current !== null && inertiaRef.current.dragging) {
      const dx = e.clientX - lastXRef.current;
      lastXRef.current = e.clientX;
      const w = canvasRef.current?.getBoundingClientRect().width ?? 560;
      if (clipId) {
        indexRef.current = scrubFrame(indexRef.current, dx, PX_PER_CLIP_FRAME, seq.meta.n);
      } else {
        inertiaRef.current.drag(dx, performance.now(), radiansPerPixel(w));
        indexRef.current = frameIndexForYaw(inertiaRef.current.yaw, seq.meta.n);
      }
      draw(seq, indexRef.current);
      setHover(null);
      return;
    }
    if (pt && labels) setHover(pickPart(seq.meta.boxes[indexRef.current] ?? {}, pt[0], pt[1]));
  };

  const onPointerUp = (e: React.PointerEvent) => {
    if (!loaded) return;
    const inertia = inertiaRef.current;
    if (inertia.dragging) {
      inertia.release(performance.now(), radiansPerPixel(canvasRef.current?.getBoundingClientRect().width ?? 560));
    }
    lastXRef.current = null;
    // Two quick taps on a library model open the live viewer (touch has no dblclick here).
    if (e.pointerType === 'touch' && canOpen && Math.abs(e.clientX - downXRef.current) < 10 && Math.abs(e.clientY - downYRef.current) < 10) {
      const now = performance.now();
      if (isDoubleTap(lastTapRef.current, now)) {
        lastTapRef.current = 0;
        openViewer();
      } else {
        lastTapRef.current = now;
      }
    }
    // A tap (little movement) shows the part under the finger.
    if (Math.abs(e.clientX - downXRef.current) < 6 && labels) {
      const pt = toModelPixels(e.clientX, e.clientY);
      if (pt) setHover(pickPart(loaded.meta.boxes[indexRef.current] ?? {}, pt[0], pt[1]));
    }
  };

  if ((!def && !libId) || failed) return <FallbackPicture title={title ?? def?.ar ?? 'نموذج'} />;

  const partName = (id: string | null | undefined) => def?.parts.find((p) => p.id === id)?.ar ?? null;
  const hoverName = partName(hover);
  const highlightName = partName(highlight);
  const legend = def && def.parts.length <= 6 ? def.parts : [];

  return (
    <div ref={wrapRef} className="nodrag flex h-full w-full select-none flex-col bg-white" dir="rtl">
      <div className="relative min-h-0 flex-1" style={{ touchAction: 'none' }}>
        {!loaded && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-slate-100" aria-busy="true">
            <div className="h-2 w-2/3 overflow-hidden rounded bg-slate-200">
              <div className="h-full bg-sky-500 transition-all" style={{ width: `${Math.round(progress * 100)}%` }} />
            </div>
            <span className="text-sm text-slate-500">جاري تجهيز النموذج...</span>
          </div>
        )}
        <canvas
          ref={canvasRef}
          width={tier.width}
          height={tier.height}
          className="h-full w-full select-none"
          role="img"
          aria-label={title ?? def?.ar ?? 'نموذج'}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerLeave={() => setHover(null)}
        />
        {labels && hoverName && (
          <div className="pointer-events-none absolute right-3 top-3 rounded-lg bg-slate-900/85 px-3 py-1 text-base font-semibold text-white shadow">
            {hoverName}
          </div>
        )}
        {highlightName && (
          <div className="pointer-events-none absolute bottom-3 left-3 rounded-lg bg-amber-400 px-3 py-1 text-base font-bold text-slate-900 shadow">
            {highlightName}
          </div>
        )}
        {canOpen && (
          <button
            type="button"
            onClick={() => openViewer()}
            aria-label="عرض حر"
            className="nodrag absolute bottom-3 right-3 z-10 min-h-10 rounded-lg bg-sky-600 px-3 text-sm font-bold text-white shadow-md hover:bg-sky-700"
          >
            عرض حر
          </button>
        )}
      </div>
      {legend.length > 0 && labels && (
        <div className="flex flex-wrap justify-center gap-2 px-3 pb-2 text-sm text-slate-600">
          {legend.map((p) => (
            <span key={p.id} className="rounded bg-slate-100 px-2 py-0.5">{p.ar}</span>
          ))}
        </div>
      )}
      {viewerUrl && (
        <Suspense fallback={null}>
          <LibraryViewer file={viewerUrl} edits={libId ? libraryEdits : undefined} title={title ?? def?.ar ?? 'نموذج'} onClose={() => setViewerUrl(null)} />
        </Suspense>
      )}
    </div>
  );
}
