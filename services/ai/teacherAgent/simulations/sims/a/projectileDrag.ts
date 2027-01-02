import type { DrawCtx, Params, Readout, SimModel, SimModule } from '../../types';
import { integrate } from '../../core/integrate';
import { num } from '../util';
import { BLUE, MUTED, L, R, type Pt, axes, clamp, dot, line, paper } from './kit';

const G = 9.8;

interface PD extends SimModel {
  s: number[];
  t: number;
  k: number;
  landed: boolean;
  maxY: number;
  v0: number;
  th: number;
  R0: number;
  trail: Pt[];
}

function create(p: Params): SimModel {
  const v0 = clamp(num(p, 'speed', 30), 1, 60);
  const th = (clamp(num(p, 'angle', 45), 5, 85) * Math.PI) / 180;
  const k = clamp(num(p, 'drag', 0.02), 0, 0.2);
  const m: PD = {
    s: [0, 0, v0 * Math.cos(th), v0 * Math.sin(th)],
    t: 0,
    k,
    landed: false,
    maxY: 0,
    v0,
    th,
    R0: (v0 * v0 * Math.sin(2 * th)) / G,
    trail: [[0, 0]],
    step(dt: number) {
      if (m.landed) return;
      const y = integrate(0, m.s, dt, dt, (_t, q) => {
        const sp = Math.hypot(q[2] ?? 0, q[3] ?? 0);
        return [q[2] ?? 0, q[3] ?? 0, -m.k * sp * (q[2] ?? 0), -G - m.k * sp * (q[3] ?? 0)];
      });
      m.t += dt;
      if ((y[1] ?? 0) <= 0) {
        m.landed = true;
        m.s = [y[0] ?? 0, 0, y[2] ?? 0, 0];
      } else {
        m.s = y;
      }
      m.maxY = Math.max(m.maxY, m.s[1] ?? 0);
      m.trail.push([m.s[0] ?? 0, m.s[1] ?? 0]);
      if (m.trail.length > 1500) m.trail.splice(0, 1);
    },
    readouts(): Readout[] {
      return [
        R('rng', 'المدى', 'Range', m.s[0] ?? 0, 'm', 1),
        R('H', 'أقصى ارتفاع', 'Maximum height', m.maxY, 'm', 1),
        R('t', 'الزمن', 'Time', m.t, 's', 2),
        R('sp', 'السرعة الحالية', 'Current speed', Math.hypot(m.s[2] ?? 0, m.s[3] ?? 0), 'm/s', 1),
        R('R0', 'المدى بدون مقاومة', 'Range without drag', m.R0, 'm', 1),
      ];
    },
  };
  return m;
}

export default {
  animated: true,
  create,
  draw(d: DrawCtx, model: SimModel) {
    const m = model as PD;
    const { ctx, w, h, isAr } = d;
    paper(ctx, w, h);
    const H0 = (m.v0 * Math.sin(m.th)) ** 2 / (2 * G);
    const xmax = Math.max(10, m.R0 * 1.1, ...m.trail.map((p) => p[0] * 1.05));
    const ymax = Math.max(5, H0 * 1.3, ...m.trail.map((p) => p[1] * 1.2));
    const f = axes(ctx, w * 0.12, h * 0.12, w * 0.84, h * 0.7, [0, xmax], [0, ymax], L(isAr, 'المسافة الأفقية (م)', 'Horizontal distance (m)'), L(isAr, 'الارتفاع (م)', 'Height (m)'));
    const ideal: Pt[] = [];
    const T0 = (2 * m.v0 * Math.sin(m.th)) / G;
    for (let i = 0; i <= 80; i++) {
      const t = (T0 * i) / 80;
      ideal.push([f.X(m.v0 * Math.cos(m.th) * t), f.Y(Math.max(0, m.v0 * Math.sin(m.th) * t - 0.5 * G * t * t))]);
    }
    line(ctx, ideal, '#94a3b8', 2, [6, 5]);
    line(ctx, m.trail.map(([x, y]) => [f.X(x), f.Y(y)] as Pt), BLUE, 2.5);
    const last = m.trail[m.trail.length - 1] ?? [0, 0];
    dot(ctx, f.X(last[0]), f.Y(last[1]), 7, BLUE);
    label2(ctx, L(isAr, 'خط متقطع: بدون مقاومة هواء', 'Dashed: no air drag'), w * 0.14, h * 0.07, MUTED);
    label2(ctx, L(isAr, 'أزرق: مع مقاومة الهواء', 'Blue: with air drag'), w * 0.86, h * 0.07, BLUE);
  },
};

function label2(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, color: string): void {
  ctx.font = '600 12px system-ui, Cairo, sans-serif';
  ctx.fillStyle = color;
  ctx.textAlign = x > 0 && x > 200 ? 'right' : 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(s, x, y);
}
