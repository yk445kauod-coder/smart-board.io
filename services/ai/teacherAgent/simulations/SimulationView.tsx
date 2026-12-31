import { useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { getMeta, loadSim } from './registry';
import { defaultParams, sanitizeParams } from './core/params';
import { FixedStepper, QualityGovernor, SPEEDS } from './core/loop';
import type { DrawCtx, Params, SimModel, SimModule } from './types';

export interface SimulationViewProps {
  simId: string;
  params?: Params;
  autoplay?: boolean;
  isAr: boolean;
  /** Pass false on a static board snapshot so the canvas is drawn once and nothing runs. */
  interactive?: boolean;
}

const frameBox: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 8,
  background: '#ffffff',
  borderRadius: 12,
  padding: 10,
  boxSizing: 'border-box',
  fontFamily: 'system-ui, "Noto Naskh Arabic", Cairo, sans-serif',
  color: '#0f172a',
  width: '100%',
  height: '100%',
  overflow: 'hidden',
};

const btn: CSSProperties = {
  minHeight: 36,
  minWidth: 36,
  padding: '4px 10px',
  borderRadius: 8,
  border: '1px solid #cbd5e1',
  background: '#f8fafc',
  cursor: 'pointer',
  fontSize: 14,
};

/**
 * One simulation on the board: canvas, play/pause/reset, speed, sliders and toggles, live readouts.
 * The physics runs in fixed steps (see core/loop.ts); the canvas size follows the box it sits in.
 */
export default function SimulationView({ simId, params, autoplay = false, isAr, interactive = true }: SimulationViewProps) {
  const meta = getMeta(simId);
  const [mod, setMod] = useState<SimModule | null>(null);
  const [error, setError] = useState(false);
  const [values, setValues] = useState<Params>(() => {
    if (!meta) return {};
    return sanitizeParams(meta, params ?? defaultParams(meta)).params;
  });
  const [playing, setPlaying] = useState(autoplay && interactive);
  const [speedIndex, setSpeedIndex] = useState(2);
  const [tick, setTick] = useState(0);
  const [model, setModel] = useState<SimModel | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const boxRef = useRef<HTMLDivElement | null>(null);
  const sizeRef = useRef({ w: 0, h: 0 });
  const timeRef = useRef(0);
  const modelRef = useRef<SimModel | null>(null);
  const valuesRef = useRef<Params>(values);
  const modRef = useRef<SimModule | null>(null);
  const governor = useMemo(() => new QualityGovernor(), []);
  const [visible, setVisible] = useState(true);

  // Off-screen simulations stop stepping and drawing; they resume when scrolled back into view.
  useEffect(() => {
    const box = boxRef.current;
    if (!box || typeof IntersectionObserver === 'undefined') return undefined;
    const io = new IntersectionObserver(([entry]) => setVisible(entry?.isIntersecting ?? true));
    io.observe(box);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    let alive = true;
    if (!meta) return undefined;
    loadSim(simId)
      .then((m) => alive && (setMod(m), (modRef.current = m)))
      .catch(() => alive && setError(true));
    return () => {
      alive = false;
    };
  }, [simId, meta]);

  // Rebuild the model whenever the module or the parameters change (this is also "reset").
  useEffect(() => {
    if (!mod) return;
    const m = mod.create(values);
    modelRef.current = m;
    valuesRef.current = values;
    timeRef.current = 0;
    setModel(m);
    setTick((t) => t + 1);
  }, [mod, values]);

  // Canvas size follows the container, at the governor's pixel ratio.
  useEffect(() => {
    const box = boxRef.current;
    const canvas = canvasRef.current;
    if (!box || !canvas || typeof ResizeObserver === 'undefined') return undefined;
    const fit = () => {
      const r = box.getBoundingClientRect();
      const s = governor.scale();
      const w = Math.max(160, Math.floor(r.width));
      const h = Math.max(120, Math.floor(r.height));
      sizeRef.current = { w, h };
      canvas.width = Math.floor(w * s);
      canvas.height = Math.floor(h * s);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      setTick((t) => t + 1);
    };
    const ro = new ResizeObserver(fit);
    ro.observe(box);
    fit();
    return () => ro.disconnect();
  }, [governor]);

  // Drawing loop: fixed-step physics, one draw per frame, frame times feed the quality governor.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !mod) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;
    const stepper = new FixedStepper();
    let raf = 0;
    let last = performance.now();
    let live = playing && visible && interactive && mod.animated;
    const drawNow = () => {
      const m = modelRef.current;
      if (!m) return;
      const { w, h } = sizeRef.current;
      const s = governor.scale();
      ctx.setTransform(s, 0, 0, s, 0, 0);
      const d: DrawCtx = { ctx, w, h, isAr };
      mod.draw(d, m, valuesRef.current, timeRef.current);
    };
    const frame = (now: number) => {
      const frameMs = now - last;
      last = now;
      governor.push(frameMs);
      const m = modelRef.current;
      if (live && m) {
        const steps = stepper.advance(frameMs / 1000, SPEEDS[speedIndex] ?? 1);
        for (let i = 0; i < steps; i++) {
          m.step(1 / 120);
          timeRef.current += 1 / 120;
        }
      }
      drawNow();
      if (live) raf = requestAnimationFrame(frame);
    };
    drawNow();
    if (live) raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      live = false;
    };
  }, [mod, playing, speedIndex, tick, interactive, governor, isAr, visible]);

  if (!meta) return <div style={frameBox}>{isAr ? 'المحاكاة غير متاحة' : 'Simulation not available'}</div>;

  const title = isAr ? meta.title.ar : meta.title.en;
  const readouts = model ? model.readouts() : [];
  const bars = model?.bars ? model.bars() : [];

  const setNumber = (key: string, v: number) => setValues((prev) => ({ ...prev, [key]: v }));
  const setBool = (key: string, v: boolean) => setValues((prev) => ({ ...prev, [key]: v }));
  const reset = () => setValues((prev) => ({ ...prev }));

  return (
    <div style={{ ...frameBox, direction: isAr ? 'rtl' : 'ltr' }} className="nodrag nowheel" onPointerDown={(e) => e.stopPropagation()}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
        <strong style={{ fontSize: 15, marginInlineEnd: 'auto' }}>{title}</strong>
        {interactive && mod?.animated && (
          <button style={btn} aria-label={playing ? (isAr ? 'إيقاف مؤقت' : 'Pause') : (isAr ? 'تشغيل' : 'Play')} onClick={() => setPlaying((p) => !p)}>
            {playing ? (isAr ? 'إيقاف' : 'Pause') : (isAr ? 'تشغيل' : 'Play')}
          </button>
        )}
        {interactive && (
          <button style={btn} onClick={reset}>{isAr ? 'إعادة' : 'Reset'}</button>
        )}
        {interactive && mod?.animated && SPEEDS.map((s, i) => (
          <button key={s} style={{ ...btn, fontWeight: i === speedIndex ? 700 : 400 }} onClick={() => setSpeedIndex(i)}>
            {s}x
          </button>
        ))}
      </div>
      <div ref={boxRef} style={{ position: 'relative', flex: '1 1 auto', minHeight: 160 }}>
        <canvas ref={canvasRef} style={{ display: 'block', borderRadius: 8, background: '#f8fafc' }} />
        {error && <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center' }}>{isAr ? 'تعذر تحميل المحاكاة' : 'Could not load simulation'}</div>}
      </div>
      {interactive && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 6 }}>
          {meta.params.map((p) => {
            const label = isAr ? p.label.ar : p.label.en;
            if (p.kind === 'bool') {
              return (
                <label key={p.key} style={{ display: 'flex', alignItems: 'center', gap: 6, minHeight: 36, fontSize: 14 }}>
                  <input type="checkbox" checked={Boolean(values[p.key])} onChange={(e) => setBool(p.key, e.target.checked)} style={{ width: 22, height: 22 }} />
                  {label}
                </label>
              );
            }
            const v = typeof values[p.key] === 'number' ? (values[p.key] as number) : p.default;
            return (
              <label key={p.key} style={{ display: 'flex', flexDirection: 'column', fontSize: 13 }}>
                <span>{label}: <strong>{Number(v.toFixed(2))}{p.unit ? ` ${p.unit}` : ''}</strong></span>
                <input
                  type="range"
                  min={p.min}
                  max={p.max}
                  step={p.step}
                  value={v}
                  onChange={(e) => setNumber(p.key, Number(e.target.value))}
                  style={{ width: '100%', minHeight: 28 }}
                />
              </label>
            );
          })}
        </div>
      )}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, fontSize: 13 }}>
        {readouts.map((r) => (
          <span key={r.key}>
            {isAr ? r.label.ar : r.label.en}: <strong>{Number(r.value.toFixed(r.digits ?? 2))}{r.unit ? ` ${r.unit}` : ''}</strong>
          </span>
        ))}
        {bars.map((b) => (
          <span key={b.key} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            {isAr ? b.label.ar : b.label.en}
            <span style={{ display: 'inline-block', width: 80, height: 8, background: '#e2e8f0', borderRadius: 4, overflow: 'hidden' }}>
              <span style={{ display: 'block', height: 8, width: `${Math.min(100, (b.value / Math.max(b.max, 1e-9)) * 100)}%`, background: b.color }} />
            </span>
          </span>
        ))}
      </div>
    </div>
  );
}
