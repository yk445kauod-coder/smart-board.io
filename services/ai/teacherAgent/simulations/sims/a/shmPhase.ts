import type { DrawCtx, Params, Readout, SimModel, SimModule } from '../../types';
import { integrate } from '../../core/integrate';
import { num } from '../util';
import { BLUE, GREEN, MUTED, L, R, type Pt, axes, blockSq, clamp, coil, ground, line, paper, push, label } from './kit';

interface SHM extends SimModel {
  x: number;
  v: number;
  t: number;
  A: number;
  k: number;
  m: number;
  trail: Pt[];
}

function create(p: Params): SimModel {
  const A = clamp(num(p, 'amp', 0.6), 0.2, 1);
  const k = clamp(num(p, 'k', 8), 1, 20);
  const m = clamp(num(p, 'mass', 1), 0.5, 5);
  const s: SHM = {
    x: A,
    v: 0,
    t: 0,
    A,
    k,
    m,
    trail: [],
    step(dt: number) {
      const y = integrate(s.t, [s.x, s.v], s.t + dt, dt, (_t, q) => [q[1] ?? 0, -(s.k / s.m) * (q[0] ?? 0)]);
      s.x = y[0] ?? 0;
      s.v = y[1] ?? 0;
      s.t += dt;
      push(s.trail, [s.x, s.v], 500);
    },
    readouts(): Readout[] {
      const w = Math.sqrt(s.k / s.m);
      return [
        R('w', 'التردد الزاوي', 'Angular frequency', w, 'rad/s', 2),
        R('T', 'الزمن الدوري', 'Period', (2 * Math.PI) / w, 's', 2),
        R('x', 'الإزاحة', 'Displacement', s.x, 'm', 3),
        R('v', 'السرعة', 'Velocity', s.v, 'm/s', 3),
        R('E', 'الطاقة الكلية', 'Total energy', 0.5 * s.k * s.x * s.x + 0.5 * s.m * s.v * s.v, 'J', 3),
      ];
    },
  };
  return s;
}

export default {
  animated: true,
  create,
  draw(d: DrawCtx, model: SimModel) {
    const m = model as SHM;
    const { ctx, w, h, isAr } = d;
    paper(ctx, w, h);
    const cy = h * 0.42;
    const sc = (w * 0.3) / m.A;
    const eq = w * 0.22;
    const wallX = w * 0.04;
    ground(ctx, wallX, eq + m.A * sc * 1.3, cy + 50);
    const bx = eq + m.x * sc;
    coil(ctx, wallX + 6, cy, bx - 36, cy, 10, 7, '#475569', 2);
    blockSq(ctx, bx, cy, 50, BLUE, L(isAr, 'كتلة', 'm'));
    line(ctx, [[eq, cy - 40], [eq, cy + 40]], '#cbd5e1', 1, [3, 3]);
    const wv = Math.sqrt(m.k / m.m);
    const vmax = Math.max(0.1, 1.2 * wv * m.A);
    const f = axes(ctx, w * 0.56, h * 0.18, w * 0.38, h * 0.6, [-1.2 * m.A, 1.2 * m.A], [-vmax, vmax], L(isAr, 'الإزاحة x (م)', 'Displacement x (m)'), L(isAr, 'السرعة v (م/ث)', 'Velocity v (m/s)'));
    const pts: Pt[] = m.trail.map(([x, v]) => [f.X(x), f.Y(v)]);
    line(ctx, pts, GREEN, 2);
    label(ctx, L(isAr, 'مخطط الطور: منحنى مغلق', 'Phase plot: a closed loop'), w * 0.75, h * 0.1, { size: 12, align: 'center', color: MUTED });
    label(ctx, L(isAr, 'الزنبرك والكتلة', 'Spring and mass'), w * 0.22, h * 0.1, { size: 12, align: 'center', color: MUTED });
  },
};
