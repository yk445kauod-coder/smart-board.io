import type { Bar, DrawCtx, Params, SimModel, SimModule } from '../../types';
import { K, box, card, clamp, dot, fmt, legend, label, plot, ro, seg, strokeFn, tr } from './kit';
import { num } from '../util';

interface PG extends SimModel {
  t: number;
  N: number;
  r: number;
  Kc: number;
  N0: number;
  hist: number[][];
  acc: number;
}

function create(p: Params): SimModel {
  const r = clamp(num(p, 'r', 0.4), 0.01, 1);
  const Kc = clamp(num(p, 'K', 300), 50, 1000);
  const N0 = clamp(num(p, 'N0', 20), 1, Kc);
  const speed = clamp(num(p, 'speed', 5), 1, 20);
  const m: PG = {
    t: 0,
    N: N0,
    r,
    Kc,
    N0,
    hist: [[0, N0]],
    acc: 0,
    step(dt: number) {
      // Logistic growth dN/dt = rN(1 - N/K), integrated with RK4 in years.
      let left = clamp(dt, 0, 0.1) * speed;
      const f = (n: number) => m.r * n * (1 - n / m.Kc);
      while (left > 1e-9) {
        const h = Math.min(left, 0.25);
        const k1 = f(m.N);
        const k2 = f(m.N + (h / 2) * k1);
        const k3 = f(m.N + (h / 2) * k2);
        const k4 = f(m.N + h * k3);
        m.N = Math.max(0, m.N + (h / 6) * (k1 + 2 * k2 + 2 * k3 + k4));
        m.t += h;
        left -= h;
        m.acc += h;
        if (m.acc >= 0.5) {
          m.acc -= 0.5;
          m.hist.push([m.t, m.N]);
          if (m.hist.length > 400) m.hist.shift();
        }
      }
    },
    readouts() {
      return [
        ro('t', 'الزمن (سنوات)', 'Time (years)', m.t, '', 1),
        ro('N', 'عدد السكان N', 'Population N', m.N, '', 1),
        ro('exp', 'النمو الأسي بدون حد', 'Exponential (no limit)', Math.min(m.N0 * Math.exp(m.r * m.t), 1e7), '', 0),
        ro('frac', 'نسبة السعة N/K', 'Share of capacity N/K', m.N / m.Kc, '', 2),
        ro('double', 'زمن مضاعفة السكان (سنة)', 'Doubling time (years)', Math.LN2 / m.r, '', 1),
      ];
    },
    bars(): Bar[] {
      return [{ key: 'N', label: { ar: 'السكان', en: 'Population' }, value: m.N, max: m.Kc, color: K.green }];
    },
  };
  return m;
}

export default {
  animated: true,
  create,
  draw(d: DrawCtx, model: SimModel, prm: Params) {
    const m = model as PG;
    const { ctx, w, h } = d;
    card(d, tr(d, 'النمو السكاني: أسي مقابل لوجستي', 'Population growth: exponential vs logistic'));
    const tEnd = m.hist.reduce((acc, s) => Math.max(acc, s[0]), 0);
    const yMax = m.Kc * 1.3;
    const pl = plot(ctx, [w * 0.46, 56, w - 26, h - 70], [0, Math.max(20, tEnd)], [0, yMax], tr(d, 'الزمن (سنوات)', 'Time (years)'), tr(d, 'عدد السكان', 'Population'));
    const r = clamp(num(prm, 'r', 0.4), 0.01, 1);
    const N0 = clamp(num(prm, 'N0', 20), 1, m.Kc);
    strokeFn(ctx, pl, (x) => N0 * Math.exp(r * x), 0, Math.max(20, tEnd), 0, yMax, K.amber, 2, [6, 4]);
    seg(ctx, [[pl.x0, pl.Y(m.Kc)], [pl.x1, pl.Y(m.Kc)]], K.faint, 1.5, [3, 3]);
    label(ctx, `K = ${fmt(m.Kc, 0)}`, pl.x1 - 4, pl.Y(m.Kc) - 10, { size: 11, color: K.sub, align: 'right' });
    seg(ctx, m.hist.map((s) => [pl.X(s[0]), pl.Y(s[1])]), K.green, 2.8);
    legend(ctx, pl.x0 + 12, pl.y0 + 12, K.green, tr(d, 'لوجستي (له حد)', 'Logistic (with limit)'));
    legend(ctx, pl.x0 + 12, pl.y0 + 28, K.amber, tr(d, 'أسي (بدون حد)', 'Exponential (no limit)'));
    // Individuals: one dot per 1/60 of the capacity, so the picture fills up as N approaches K.
    const count = Math.round((m.N / m.Kc) * 60);
    const bx = 24;
    const by = 56;
    const bw = w * 0.38;
    const bh = h - 110;
    box(ctx, bx, by, bw, bh, 8, '#f8fafc', '#e2e8f0');
    for (let i = 0; i < 60; i++) {
      const c = i % 6;
      const rw = Math.floor(i / 6);
      dot(ctx, bx + 14 + c * ((bw - 28) / 6), by + 16 + rw * ((bh - 30) / 10), 4.5, i < count ? K.green : '#e2e8f0');
    }
    label(ctx, tr(d, 'الأفراد', 'Individuals'), bx + bw / 2, h - 36, { size: 12, color: K.sub, align: 'center' });
  },
} satisfies SimModule;
