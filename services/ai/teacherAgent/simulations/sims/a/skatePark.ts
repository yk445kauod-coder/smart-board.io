import type { Bar, DrawCtx, Params, Readout, SimModel, SimModule } from '../../types';
import { integrate } from '../../core/integrate';
import { num } from '../util';
import { BLUE, ORANGE, L, R, clamp, dot, label, line, paper } from './kit';

const G = 9.8;

interface SP extends SimModel {
  x: number;
  v: number;
  H: number;
  m: number;
  E0: number;
  bars(): Bar[];
}

const yOf = (H: number, x: number) => H * x * x;

function create(p: Params): SimModel {
  const H = clamp(num(p, 'height', 1), 0.2, 2);
  const x0 = clamp(num(p, 'start', 1), -1.2, 1.2);
  const m = clamp(num(p, 'mass', 2), 0.5, 5);
  const s: SP = {
    x: x0,
    v: 0,
    H,
    m,
    E0: m * G * yOf(H, x0),
    step(dt: number) {
      const y = integrate(0, [s.x, s.v], dt, dt, (_t, q) => {
        const yp = 2 * s.H * (q[0] ?? 0);
        const vx = q[1] ?? 0;
        return [vx, -(G * yp + yp * 2 * s.H * vx * vx) / (1 + yp * yp)];
      });
      s.x = y[0] ?? 0;
      s.v = y[1] ?? 0;
    },
    readouts(): Readout[] {
      const yp = 2 * s.H * s.x;
      const speed = Math.abs(s.v) * Math.sqrt(1 + yp * yp);
      const ke = 0.5 * s.m * speed * speed;
      const pe = s.m * G * yOf(s.H, s.x);
      return [
        R('h', 'الارتفاع', 'Height', yOf(s.H, s.x), 'm', 2),
        R('ke', 'الطاقة الحركية', 'Kinetic energy', ke, 'J', 2),
        R('pe', 'طاقة الوضع', 'Potential energy', pe, 'J', 2),
        R('E', 'الطاقة الكلية', 'Total energy', ke + pe, 'J', 2),
        R('sp', 'السرعة', 'Speed', speed, 'm/s', 2),
      ];
    },
    bars(): Bar[] {
      const yp = 2 * s.H * s.x;
      const speed = Math.abs(s.v) * Math.sqrt(1 + yp * yp);
      const max = Math.max(0.01, s.E0);
      return [
        { key: 'ke', label: { ar: 'حركية', en: 'Kinetic' }, value: 0.5 * s.m * speed * speed, max, color: ORANGE },
        { key: 'pe', label: { ar: 'وضع', en: 'Potential' }, value: s.m * G * yOf(s.H, s.x), max, color: BLUE },
      ];
    },
  };
  return s;
}

export default {
  animated: true,
  create,
  draw(d: DrawCtx, model: SimModel) {
    const m = model as SP;
    const { ctx, w, h, isAr } = d;
    paper(ctx, w, h);
    const base = h * 0.9;
    const sx = (w * 0.4) / 1.3;
    const sy = (h * 0.62) / (1.44 * m.H);
    const X = (x: number) => w / 2 + x * sx;
    const Y = (y: number) => base - y * sy;
    const pts: [number, number][] = [];
    for (let x = -1.3; x <= 1.3001; x += 0.02) pts.push([X(x), Y(yOf(m.H, x))]);
    line(ctx, pts, '#475569', 3);
    dot(ctx, X(m.x), Y(yOf(m.H, m.x)) - 10, 9, ORANGE);
    line(ctx, [[X(-1.3), base], [X(1.3), base]], '#cbd5e1', 1);
    label(ctx, L(isAr, 'مسار التزلج (بدون احتكاك)', 'Skate track (no friction)'), w / 2, 20, { size: 13, align: 'center', color: '#475569' });
    label(ctx, L(isAr, 'الكرة تتحول بين الوضع والحركة', 'The ball trades height for speed'), w / 2, h - 14, { size: 12, align: 'center', color: '#64748b' });
  },
};
