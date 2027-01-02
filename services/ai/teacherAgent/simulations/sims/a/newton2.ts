import type { DrawCtx, Params, Readout, SimModel, SimModule } from '../../types';
import { integrate } from '../../core/integrate';
import { num } from '../util';
import { BLUE, MUTED, ORANGE, L, R, type Pt, axes, blockSq, clamp, ground, line, paper, push, vec } from './kit';

interface N2 extends SimModel {
  x: number;
  v: number;
  t: number;
  a: number;
  F: number;
  m: number;
  hist: Pt[];
  next: number;
}

function create(p: Params): SimModel {
  const F = clamp(num(p, 'force', 10), 0, 50);
  const mass = clamp(num(p, 'mass', 2), 0.5, 10);
  const s: N2 = {
    x: 0,
    v: 0,
    t: 0,
    a: F / mass,
    F,
    m: mass,
    hist: [],
    next: 0,
    step(dt: number) {
      const y = integrate(s.t, [s.x, s.v], s.t + dt, dt, (_t, q) => [q[1] ?? 0, s.F / s.m]);
      s.x = y[0] ?? 0;
      s.v = y[1] ?? 0;
      s.t += dt;
      s.a = s.F / s.m;
      if (s.t >= s.next) {
        push(s.hist, [s.t, s.v], 400);
        s.next += 0.1;
      }
    },
    readouts(): Readout[] {
      return [
        R('a', 'التسارع', 'Acceleration', s.a, 'm/s²', 2),
        R('v', 'السرعة', 'Speed', s.v, 'm/s', 2),
        R('p', 'كمية الحركة', 'Momentum', s.m * s.v, 'kg·m/s', 2),
        R('x', 'المسافة المقطوعة', 'Distance', s.x, 'm', 2),
        R('t', 'الزمن', 'Time', s.t, 's', 1),
      ];
    },
  };
  return s;
}

export default {
  animated: true,
  create,
  draw(d: DrawCtx, model: SimModel) {
    const m = model as N2;
    const { ctx, w, h, isAr } = d;
    paper(ctx, w, h);
    const gy = h * 0.46;
    const x0 = w * 0.06;
    const x1 = w * 0.94;
    ground(ctx, x0, x1, gy);
    const pos = ((m.x % 10) + 10) % 10;
    const cx = x0 + 50 + (pos / 10) * (x1 - x0 - 100);
    blockSq(ctx, cx, gy - 34, 60, BLUE, L(isAr, 'عربة', 'Cart'));
    vec(ctx, cx + 36, gy - 34, (m.F * w * 0.2) / 50, 0, ORANGE, 'F');
    label2(ctx, L(isAr, 'a = F ÷ m', 'a = F / m'), w / 2, 18);
    const t0 = Math.max(0, m.t - 30);
    const t1 = Math.max(30, m.t);
    const vmax = Math.max(1, ...m.hist.map((p) => p[1]));
    const f = axes(ctx, w * 0.14, h * 0.6, w * 0.8, h * 0.28, [t0, t1], [0, vmax * 1.1], L(isAr, 'الزمن (ث)', 'Time (s)'), L(isAr, 'السرعة (م/ث)', 'Speed (m/s)'));
    const pts: Pt[] = m.hist.filter((p) => p[0] >= t0).map(([t, v]) => [f.X(t), f.Y(v)]);
    line(ctx, pts, MUTED, 2);
  },
};

function label2(ctx: CanvasRenderingContext2D, s: string, x: number, y: number): void {
  ctx.font = '700 15px system-ui, Cairo, sans-serif';
  ctx.fillStyle = '#0f172a';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(s, x, y);
}
