import type { DrawCtx, Params, Readout, SimModel, SimModule } from '../../types';
import { num, rng } from '../util';
import { BLUE, ORANGE, L, R, clamp, dot, label, paper, rect } from './kit';

const T_REF = 300;
const BOX = 4;

interface KG extends SimModel {
  n: number;
  T: number;
  x: number[];
  y: number[];
  vx: number[];
  vy: number[];
  t: number;
}

function create(p: Params): SimModel {
  const n = Math.round(clamp(num(p, 'count', 60), 10, 150));
  const T = clamp(num(p, 'temp', 300), 100, 600);
  const rand = rng(7);
  const s: KG = {
    n,
    T,
    x: [],
    y: [],
    vx: [],
    vy: [],
    t: 0,
    step(dt: number) {
      s.t += dt;
      const sp = Math.sqrt(s.T / T_REF);
      for (let i = 0; i < s.n; i++) {
        let x = (s.x[i] ?? 0) + (s.vx[i] ?? 0) * dt;
        let y = (s.y[i] ?? 0) + (s.vy[i] ?? 0) * dt;
        let vx = s.vx[i] ?? 0;
        let vy = s.vy[i] ?? 0;
        if (x < -BOX || x > BOX) { x = Math.max(-BOX, Math.min(BOX, x)); vx = -vx; }
        if (y < -BOX || y > BOX) { y = Math.max(-BOX, Math.min(BOX, y)); vy = -vy; }
        s.x[i] = x; s.y[i] = y; s.vx[i] = vx; s.vy[i] = vy;
      }
      void sp;
    },
    readouts(): Readout[] {
      let e = 0;
      for (let i = 0; i < s.n; i++) e += (s.vx[i] ?? 0) ** 2 + (s.vy[i] ?? 0) ** 2;
      const v2 = s.n ? e / s.n : 0;
      const area = (2 * BOX) * (2 * BOX);
      return [
        R('T', 'درجة الحرارة', 'Temperature', s.T, 'K', 0),
        R('vrms', 'متوسط السرعة (جذر متوسط المربع)', 'Root-mean-square speed', Math.sqrt(v2), 'units', 2),
        R('P', 'الضغط (نسبي)', 'Pressure (relative)', (s.n * v2) / (3 * area), '', 2),
        R('N', 'عدد الجزيئات', 'Number of particles', s.n, '', 0),
      ];
    },
  };
  void rand;
  // Initial state: random positions, speeds scaled with sqrt(T).
  const init = rng(11);
  const sc = Math.sqrt(T / T_REF);
  for (let i = 0; i < n; i++) {
    s.x.push((init() * 2 - 1) * BOX * 0.95);
    s.y.push((init() * 2 - 1) * BOX * 0.95);
    const a = init() * Math.PI * 2;
    const sp = 1.6 * sc * (0.6 + init() * 0.8);
    s.vx.push(sp * Math.cos(a));
    s.vy.push(sp * Math.sin(a));
  }
  return s;
}

export default {
  animated: true,
  create,
  draw(d: DrawCtx, model: SimModel) {
    const m = model as KG;
    const { ctx, w, h, isAr } = d;
    paper(ctx, w, h);
    const size = Math.min(w * 0.7, h * 0.7);
    const x0 = (w - size) / 2;
    const y0 = h * 0.14;
    const sc = size / (2 * BOX);
    rect(ctx, x0, y0, size, size, 6, '#f8fafc', '#475569');
    for (let i = 0; i < m.n; i++) {
      const sp = Math.hypot(m.vx[i] ?? 0, m.vy[i] ?? 0);
      const col = sp > 1.6 ? ORANGE : BLUE;
      dot(ctx, x0 + size / 2 + (m.x[i] ?? 0) * sc, y0 + size / 2 - (m.y[i] ?? 0) * sc, 4, col);
    }
    label(ctx, L(isAr, 'جزيئات غاز داخل وعاء', 'Gas molecules in a box'), w / 2, h - 36, { size: 13, align: 'center', color: '#334155' });
    label(ctx, L(isAr, 'كلما ارتفعت الحرارة زادت سرعة الجزيئات والضغط', 'Higher temperature: faster molecules and higher pressure'), w / 2, h - 14, { size: 12, align: 'center', color: '#64748b' });
  },
};
