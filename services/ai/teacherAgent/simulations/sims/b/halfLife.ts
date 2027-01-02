import type { DrawCtx, Params, SimModel, SimModule } from '../../types';
import { card, clamp, K, fmt, label, plot, ro, seg } from './kit';
import { num, rng } from '../util';

interface HL extends SimModel {
  t: number;
  tau: number;
  n0: number;
  decay: number[]; // sorted decay times for the n0 nuclei
}

function create(p: Params): SimModel {
  const n0 = Math.round(clamp(num(p, 'n0', 100), 20, 200));
  const T = clamp(num(p, 'halfLife', 5), 1, 20);
  const tau = T / Math.LN2;
  const rand = rng(7);
  const decay: number[] = [];
  for (let i = 0; i < n0; i++) {
    const u = Math.max(rand(), 1e-9);
    decay.push(-tau * Math.log(u));
  }
  decay.sort((a, b) => a - b);
  const m: HL = {
    t: 0,
    tau,
    n0,
    decay,
    step(dt: number) {
      m.t += dt;
    },
    readouts() {
      const alive = countAlive(m, m.t);
      return [
        ro('N', 'عدد الأنوية الباقية', 'Nuclei left', alive, '', 0),
        ro('frac', 'النسبة الباقية', 'Fraction left', alive / n0, '', 2),
        ro('theory', 'المتوقع بالنظرية', 'Theory (N0·2^(−t/T½))', n0 * Math.pow(2, -m.t / T), '', 1),
        ro('halves', 'عدد عمرات النصف', 'Half-lives passed', m.t / T, '', 2),
      ];
    },
  };
  return m;
}

function countAlive(m: HL, t: number): number {
  // Count decay times greater than t (binary search on sorted array).
  let lo = 0;
  let hi = m.decay.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (m.decay[mid] <= t) lo = mid + 1;
    else hi = mid;
  }
  return m.decay.length - lo;
}

export default {
  animated: true,
  create,
  draw(d: DrawCtx, model: SimModel, params: Params) {
    const m = model as HL;
    const { ctx, w, h } = d;
    const t = (ar: string, en: string) => (d.isAr ? ar : en);
    card(d, t('عمر النصف للنشاط الإشعاعي', 'Radioactive half-life'));
    const T = clamp(num(params, 'halfLife', 5), 1, 20);
    const total = m.n0;
    // Grid of nuclei: each one turns grey when it decays.
    const cols = Math.ceil(Math.sqrt(total * 1.6));
    const rows = Math.ceil(total / cols);
    const gx0 = 30;
    const gy0 = 64;
    const gw = Math.min(w * 0.5, h * 0.55);
    const cell = Math.min(gw / cols, (h * 0.55) / rows);
    for (let i = 0; i < total; i++) {
      const c = i % cols;
      const r = Math.floor(i / cols);
      const x = gx0 + c * cell + cell / 2;
      const y = gy0 + r * cell + cell / 2;
      const alive = m.decay[i] > m.t;
      ctx.beginPath();
      ctx.arc(x, y, Math.max(2, cell * 0.34), 0, Math.PI * 2);
      ctx.fillStyle = alive ? K.teal : '#cbd5e1';
      ctx.fill();
    }
    // Count history graph.
    const pl = plot(ctx, [w * 0.58, 64, w - 26, h - 70], [0, Math.max(6 * T, m.t)], [0, total * 1.05], t('الزمن (ث)', 'Time (s)'), t('عدد الأنوية', 'Nuclei'));
    const pts: number[][] = [];
    const tEnd = m.t;
    for (let i = 0; i <= 120; i++) {
      const tt = (tEnd * i) / 120;
      pts.push([pl.X(tt), pl.Y(countAlive(m, tt))]);
    }
    seg(ctx, pts, K.teal, 2.5);
    const theory: number[][] = [];
    for (let i = 0; i <= 120; i++) {
      const tt = (Math.max(6 * T, tEnd) * i) / 120;
      theory.push([pl.X(tt), pl.Y(total * Math.pow(2, -tt / T))]);
    }
    seg(ctx, theory, K.faint, 1.5, [5, 4]);
    // Half-life markers.
    for (let k = 1; k <= 3; k++) {
      const tt = k * T;
      seg(ctx, [[pl.X(tt), pl.Y(0)], [pl.X(tt), pl.Y(total / Math.pow(2, k))]], K.amber, 1, [3, 3]);
      label(ctx, `${k}·T½`, pl.X(tt), pl.Y(0) + 14, { size: 10, color: K.amber, align: 'center' });
    }
    label(ctx, t(`عدد الأنوية ${total} ونصف العمر ${fmt(T, 1)} ث`, `${total} nuclei, half-life ${fmt(T, 1)} s`), w / 2, h - 16, { size: 12, color: K.sub, align: 'center' });
  },
} satisfies SimModule;
