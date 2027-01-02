import type { DrawCtx, Params, Readout, SimModel, SimModule } from '../../types';
import { num, rng } from '../util';
import { BLUE, ORANGE, L, R, type Pt, clamp, dot, label, line, paper, gauss } from './kit';

const BOX = 3;
const DRAG = 1;

interface BM extends SimModel {
  T: number;
  D: number;
  t: number;
  x: number[];
  y: number[];
  x0: number[];
  y0: number[];
  trail: Pt[];
  rand: () => number;
}

function create(p: Params): SimModel {
  const T = clamp(num(p, 'temp', 300), 100, 600);
  const N = Math.round(clamp(num(p, 'count', 30), 5, 80));
  const D = 0.02 * (T / 300);
  const rand = rng(21);
  const s: BM = {
    T,
    D,
    t: 0,
    x: [],
    y: [],
    x0: [],
    y0: [],
    trail: [],
    rand,
    step(dt: number) {
      s.t += dt;
      const sd = Math.sqrt(2 * s.D * dt);
      for (let i = 0; i < s.x.length; i++) {
        let x = (s.x[i] ?? 0) + gauss(rand) * sd;
        let y = (s.y[i] ?? 0) + gauss(rand) * sd;
        x = Math.max(-BOX, Math.min(BOX, x));
        y = Math.max(-BOX, Math.min(BOX, y));
        s.x[i] = x;
        s.y[i] = y;
      }
      void DRAG;
    },
    readouts(): Readout[] {
      let msd = 0;
      for (let i = 0; i < s.x.length; i++) {
        msd += ((s.x[i] ?? 0) - (s.x0[i] ?? 0)) ** 2 + ((s.y[i] ?? 0) - (s.y0[i] ?? 0)) ** 2;
      }
      msd = s.x.length ? msd / s.x.length : 0;
      return [
        R('T', 'درجة الحرارة', 'Temperature', s.T, 'K', 0),
        R('D', 'معامل الانتشار', 'Diffusion coefficient', s.D, 'units', 3),
        R('msd', 'متوسط مربع الإزاحة', 'Mean squared displacement', msd, 'units', 2),
        R('th', 'المتوقع = 4Dt', 'Expected = 4Dt', 4 * s.D * s.t, 'units', 2),
        R('t', 'الزمن', 'Time', s.t, 's', 1),
      ];
    },
  };
  for (let i = 0; i < N; i++) {
    const x = (rand() * 2 - 1) * BOX * 0.5;
    const y = (rand() * 2 - 1) * BOX * 0.5;
    s.x.push(x);
    s.y.push(y);
    s.x0.push(x);
    s.y0.push(y);
  }
  return s;
}

export default {
  animated: true,
  create,
  draw(d: DrawCtx, model: SimModel) {
    const m = model as BM;
    const { ctx, w, h, isAr } = d;
    paper(ctx, w, h);
    const size = Math.min(w * 0.8, h * 0.72);
    const x0 = (w - size) / 2;
    const y0 = h * 0.12;
    const sc = size / (2 * BOX);
    ctx.save();
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x0, y0, size, size);
    ctx.restore();
    for (let i = 0; i < m.x.length; i++) {
      dot(ctx, x0 + size / 2 + (m.x[i] ?? 0) * sc, y0 + size / 2 - (m.y[i] ?? 0) * sc, 3, ORANGE);
    }
    void BLUE; void line; void m.trail;
    label(ctx, L(isAr, 'حركة براونية: جسيمات دقيقة تتحرك عشوائياً', 'Brownian motion: tiny particles move at random'), w / 2, h - 36, { size: 13, align: 'center', color: '#334155' });
    label(ctx, L(isAr, 'كلما زادت الحرارة زاد الانتشار', 'Higher temperature means faster spreading'), w / 2, h - 14, { size: 12, align: 'center', color: '#64748b' });
  },
};
