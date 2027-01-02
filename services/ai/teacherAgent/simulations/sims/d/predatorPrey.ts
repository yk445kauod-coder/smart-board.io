import { fitLegend, yTitle } from './layout';
import type { Bar, DrawCtx, Params, SimModel, SimModule } from '../../types';
import { K, card, clamp, dot, plot, ro, seg, tr } from './kit';
import { num } from '../util';

type Sample = [number, number, number];

interface PP extends SimModel {
  t: number;
  R: number;
  F: number;
  acc: number;
  hist: Sample[];
  a: number;
  b: number;
  g: number;
  d: number;
}

/** One RK4 step of the Lotka-Volterra equations: dR/dt = aR - bRF, dF/dt = dRF - gF. */
function rk4(R: number, F: number, h: number, m: PP): [number, number] {
  const f = (r: number, q: number): [number, number] => [m.a * r - m.b * r * q, m.d * r * q - m.g * q];
  const [k1r, k1f] = f(R, F);
  const [k2r, k2f] = f(R + (h / 2) * k1r, F + (h / 2) * k1f);
  const [k3r, k3f] = f(R + (h / 2) * k2r, F + (h / 2) * k2f);
  const [k4r, k4f] = f(R + h * k3r, F + h * k3f);
  return [R + (h / 6) * (k1r + 2 * k2r + 2 * k3r + k4r), F + (h / 6) * (k1f + 2 * k2f + 2 * k3f + k4f)];
}

function create(p: Params): SimModel {
  const R0 = clamp(num(p, 'prey0', 40), 5, 100);
  const F0 = clamp(num(p, 'pred0', 9), 1, 60);
  const m: PP = {
    t: 0,
    R: R0,
    F: F0,
    acc: 0,
    hist: [[0, R0, F0]],
    a: clamp(num(p, 'alpha', 0.6), 0.1, 1.5),
    b: clamp(num(p, 'beta', 0.02), 0.005, 0.1),
    g: clamp(num(p, 'gamma', 0.5), 0.1, 1.5),
    d: clamp(num(p, 'delta', 0.01), 0.002, 0.05),
    step(dt: number) {
      let left = clamp(dt, 0, 0.1);
      while (left > 1e-9) {
        const h = Math.min(left, 1 / 60);
        const [R, F] = rk4(m.R, m.F, h, m);
        m.R = Math.max(0, R);
        m.F = Math.max(0, F);
        m.t += h;
        left -= h;
        m.acc += h;
        if (m.acc >= 0.1) {
          m.acc -= 0.1;
          m.hist.push([m.t, m.R, m.F]);
          if (m.hist.length > 500) m.hist.shift();
        }
      }
    },
    readouts() {
      return [
        ro('t', 'الزمن (سنوات)', 'Time (years)', m.t, '', 1),
        ro('prey', 'الفرائس', 'Prey', m.R, '', 1),
        ro('pred', 'المفترسات', 'Predators', m.F, '', 1),
        ro('eqPrey', 'توازن الفرائس γ/δ', 'Prey equilibrium γ/δ', m.g / m.d, '', 1),
        ro('eqPred', 'توازن المفترسات α/β', 'Predator equilibrium α/β', m.a / m.b, '', 1),
      ];
    },
    bars(): Bar[] {
      const peak = m.hist.reduce((acc, s) => Math.max(acc, s[1], s[2]), 10);
      return [
        { key: 'prey', label: { ar: 'الفرائس', en: 'Prey' }, value: m.R, max: peak, color: K.green },
        { key: 'pred', label: { ar: 'المفترسات', en: 'Predators' }, value: m.F, max: peak, color: K.red },
      ];
    },
  };
  return m;
}

export default {
  animated: true,
  create,
  draw(d: DrawCtx, model: SimModel) {
    const m = model as PP;
    const { ctx, w, h } = d;
    card(d, tr(d, 'المفترس والفريسة (لوتكا-فولتيرا)', 'Predator and prey (Lotka-Volterra)'));
    const peak = m.hist.reduce((acc, s) => Math.max(acc, s[1], s[2]), 10);
    const t0 = Math.min(...m.hist.map((s) => s[0]));
    const tEnd = m.hist.reduce((acc, s) => Math.max(acc, s[0]), 0);
    const last = m.hist[m.hist.length - 1] ?? [0, m.R, m.F];
    const pl = plot(ctx, [58, 56, w * 0.5 - 12, h - 70], [t0, Math.max(t0 + 10, tEnd)], [0, peak * 1.1], tr(d, 'الزمن (سنوات)', 'Time (years)'), '');
    yTitle(ctx, tr(d, 'العدد', 'Count'), pl.x0, pl.y0, w, { size: 12 });
    seg(ctx, m.hist.map((s) => [pl.X(s[0]), pl.Y(s[1])]), K.green, 2.5);
    seg(ctx, m.hist.map((s) => [pl.X(s[0]), pl.Y(s[2])]), K.red, 2.5);
    const mid = pl.x0 + (pl.x1 - pl.x0) / 2;
    fitLegend(ctx, pl.x0 + 6, h - 16, K.green, tr(d, 'الفرائس', 'Prey'), false, pl.x0, mid - 4);
    fitLegend(ctx, mid + 6, h - 16, K.red, tr(d, 'المفترسات', 'Predators'), false, mid, pl.x1);
    const pq = plot(ctx, [w * 0.5 + 46, 56, w - 26, h - 70], [0, peak * 1.1], [0, peak * 1.1], tr(d, 'الفرائس', 'Prey'), tr(d, 'المفترسات', 'Predators'));
    seg(ctx, m.hist.map((s) => [pq.X(s[1]), pq.Y(s[2])]), K.violet, 2);
    dot(ctx, pq.X(last[1]), pq.Y(last[2]), 5, K.violet, '#ffffff');
  },
} satisfies SimModule;
