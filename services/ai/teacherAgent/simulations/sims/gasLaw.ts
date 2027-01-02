import type { DrawCtx, Params, Readout, SimModel, SimModule } from '../types';
import { clear, text } from '../core/draw';
import { num, COLORS } from './util';

const R = 0.0821; // L·atm / (mol·K)
const PARTICLES = 40;

interface GasModel extends SimModel {
  px: number[];
  py: number[];
  vx: number[];
  vy: number[];
  n: number;
  T: number;
  V: number;
}

function create(p: Params): SimModel {
  const n = Math.max(0.01, num(p, 'moles', 1));
  const T = Math.max(1, num(p, 'temperature', 300));
  const V = Math.max(0.1, num(p, 'volume', 10));
  // Deterministic layout so the picture does not jump between opens.
  let seed = 7;
  const rnd = (): number => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const px: number[] = [];
  const py: number[] = [];
  const vx: number[] = [];
  const vy: number[] = [];
  for (let i = 0; i < PARTICLES; i++) {
    px.push(rnd());
    py.push(rnd());
    const a = rnd() * Math.PI * 2;
    vx.push(Math.cos(a) * 0.6);
    vy.push(Math.sin(a) * 0.6);
  }
  const model: GasModel = {
    px,
    py,
    vx,
    vy,
    n,
    T,
    V,
    step(dt: number) {
      const k = Math.sqrt(model.T / 300);
      for (let i = 0; i < PARTICLES; i++) {
        let x = (model.px[i] ?? 0) + (model.vx[i] ?? 0) * k * dt;
        let y = (model.py[i] ?? 0) + (model.vy[i] ?? 0) * k * dt;
        let vxi = model.vx[i] ?? 0;
        let vyi = model.vy[i] ?? 0;
        if (x < 0) {
          x = -x;
          vxi = -vxi;
        } else if (x > 1) {
          x = 2 - x;
          vxi = -vxi;
        }
        if (y < 0) {
          y = -y;
          vyi = -vyi;
        } else if (y > 1) {
          y = 2 - y;
          vyi = -vyi;
        }
        model.px[i] = x;
        model.py[i] = y;
        model.vx[i] = vxi;
        model.vy[i] = vyi;
      }
    },
    readouts(): Readout[] {
      const P = (model.n * R * model.T) / model.V;
      return [
        { key: 'P', label: { ar: 'الضغط', en: 'Pressure' }, value: P, unit: 'atm', digits: 2 },
        { key: 'V', label: { ar: 'الحجم', en: 'Volume' }, value: model.V, unit: 'L', digits: 1 },
        { key: 'T', label: { ar: 'الحرارة', en: 'Temperature' }, value: model.T, unit: 'K', digits: 0 },
      ];
    },
  };
  return model;
}

export default {
  animated: true,
  create,
  draw(d: DrawCtx, model: SimModel, params: Params) {
    const m = model as GasModel;
    const { ctx, w, h } = d;
    clear(ctx, w, h);
    const V = Math.max(0.1, num(params, 'volume', 10));
    const T = Math.max(1, num(params, 'temperature', 300));
    const boxW = w * (0.3 + (0.5 * (V - 1)) / 49);
    const boxH = h * 0.55;
    const left = w * 0.08;
    const top = (h - boxH) / 2;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(left, top, boxW, boxH);
    ctx.strokeStyle = COLORS.ink;
    ctx.lineWidth = 3;
    ctx.strokeRect(left, top, boxW, boxH);
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(left + boxW, top - 6, 10, boxH + 12);
    text(ctx, 'piston', left + boxW + 14, top - 14, { size: 12, color: COLORS.muted });
    const warm = T / 300;
    for (let i = 0; i < PARTICLES; i++) {
      const x = left + (m.px[i] ?? 0) * boxW;
      const y = top + (m.py[i] ?? 0) * boxH;
      ctx.beginPath();
      ctx.arc(x, y, 4 + Math.min(2, warm), 0, Math.PI * 2);
      ctx.fillStyle = warm > 1.4 ? COLORS.ball : COLORS.accent;
      ctx.fill();
    }
  },
} satisfies SimModule;
