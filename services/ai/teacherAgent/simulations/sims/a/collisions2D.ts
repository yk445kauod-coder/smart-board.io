import type { DrawCtx, Params, Readout, SimModel, SimModule } from '../../types';
import { num } from '../util';
import { BLUE, ORANGE, L, R, clamp, dot, label, line, paper, rect, vec } from './kit';

const HX = 4;
const HY = 2.5;

interface C2 extends SimModel {
  x: number[];
  y: number[];
  vx: number[];
  vy: number[];
  m: number[];
  r: number[];
  e: number;
  t: number;
}

function create(p: Params): SimModel {
  const m1 = clamp(num(p, 'm1', 2), 0.5, 5);
  const m2 = clamp(num(p, 'm2', 2), 0.5, 5);
  const e = clamp(num(p, 'restitution', 0.8), 0, 1);
  const v = clamp(num(p, 'speed', 4), 0, 10);
  const aim = (clamp(num(p, 'aim', 0), -30, 30) * Math.PI) / 180;
  const s: C2 = {
    x: [-3, 0],
    y: [0, 0],
    vx: [v * Math.cos(aim), 0],
    vy: [v * Math.sin(aim), 0],
    m: [m1, m2],
    r: [0.2 + 0.08 * Math.sqrt(m1), 0.2 + 0.08 * Math.sqrt(m2)],
    e,
    t: 0,
    step(dt: number) {
      s.t += dt;
      for (let i = 0; i < 2; i++) {
        s.x[i] = (s.x[i] ?? 0) + (s.vx[i] ?? 0) * dt;
        s.y[i] = (s.y[i] ?? 0) + (s.vy[i] ?? 0) * dt;
        const r = s.r[i] ?? 0.2;
        if ((s.x[i] ?? 0) - r < -HX || (s.x[i] ?? 0) + r > HX) {
          s.x[i] = Math.sign(s.x[i] ?? 0) * (HX - r);
          s.vx[i] = -(s.vx[i] ?? 0);
        }
        if ((s.y[i] ?? 0) - r < -HY || (s.y[i] ?? 0) + r > HY) {
          s.y[i] = Math.sign(s.y[i] ?? 0) * (HY - r);
          s.vy[i] = -(s.vy[i] ?? 0);
        }
      }
      const dx = (s.x[1] ?? 0) - (s.x[0] ?? 0);
      const dy = (s.y[1] ?? 0) - (s.y[0] ?? 0);
      const d = Math.hypot(dx, dy);
      const rs = (s.r[0] ?? 0) + (s.r[1] ?? 0);
      if (d > 1e-9 && d < rs) {
        const nx = dx / d;
        const ny = dy / d;
        const rel = ((s.vx[0] ?? 0) - (s.vx[1] ?? 0)) * nx + ((s.vy[0] ?? 0) - (s.vy[1] ?? 0)) * ny;
        if (rel > 0) {
          const j = ((1 + s.e) * rel) / (1 / (s.m[0] ?? 1) + 1 / (s.m[1] ?? 1));
          const a = j / (s.m[0] ?? 1);
          const b = j / (s.m[1] ?? 1);
          s.vx[0] = (s.vx[0] ?? 0) - a * nx;
          s.vy[0] = (s.vy[0] ?? 0) - a * ny;
          s.vx[1] = (s.vx[1] ?? 0) + b * nx;
          s.vy[1] = (s.vy[1] ?? 0) + b * ny;
        }
        const overlap = rs - d;
        const mt = (s.m[0] ?? 1) + (s.m[1] ?? 1);
        s.x[0] = (s.x[0] ?? 0) - (nx * overlap * (s.m[1] ?? 1)) / mt;
        s.y[0] = (s.y[0] ?? 0) - (ny * overlap * (s.m[1] ?? 1)) / mt;
        s.x[1] = (s.x[1] ?? 0) + (nx * overlap * (s.m[0] ?? 1)) / mt;
        s.y[1] = (s.y[1] ?? 0) + (ny * overlap * (s.m[0] ?? 1)) / mt;
      }
    },
    readouts(): Readout[] {
      const px = (s.m[0] ?? 0) * (s.vx[0] ?? 0) + (s.m[1] ?? 0) * (s.vx[1] ?? 0);
      const py = (s.m[0] ?? 0) * (s.vy[0] ?? 0) + (s.m[1] ?? 0) * (s.vy[1] ?? 0);
      const ke = 0.5 * (s.m[0] ?? 0) * (Math.hypot(s.vx[0] ?? 0, s.vy[0] ?? 0) ** 2) + 0.5 * (s.m[1] ?? 0) * (Math.hypot(s.vx[1] ?? 0, s.vy[1] ?? 0) ** 2);
      return [
        R('px', 'كمية الحركة الكلية (س)', 'Total momentum (x)', px, 'kg·m/s', 2),
        R('py', 'كمية الحركة الكلية (ص)', 'Total momentum (y)', py, 'kg·m/s', 2),
        R('ke', 'الطاقة الحركية الكلية', 'Total kinetic energy', ke, 'J', 2),
        R('v1', 'سرعة الكرة الأولى', 'Speed of ball 1', Math.hypot(s.vx[0] ?? 0, s.vy[0] ?? 0), 'm/s', 2),
        R('v2', 'سرعة الكرة الثانية', 'Speed of ball 2', Math.hypot(s.vx[1] ?? 0, s.vy[1] ?? 0), 'm/s', 2),
      ];
    },
  };
  return s;
}

export default {
  animated: true,
  create,
  draw(d: DrawCtx, model: SimModel) {
    const m = model as C2;
    const { ctx, w, h, isAr } = d;
    paper(ctx, w, h);
    const sc = Math.min((w - 30) / (2 * HX), (h - 50) / (2 * HY));
    const ox = w / 2;
    const oy = h / 2 + 8;
    rect(ctx, ox - HX * sc, oy - HY * sc, 2 * HX * sc, 2 * HY * sc, 6, '#f1f5f9', '#94a3b8');
    line(ctx, [[ox, oy - HY * sc], [ox, oy + HY * sc]], '#cbd5e1', 1, [4, 4]);
    [0, 1].forEach((i) => {
      const x = ox + (m.x[i] ?? 0) * sc;
      const y = oy - (m.y[i] ?? 0) * sc;
      const col = i === 0 ? BLUE : ORANGE;
      dot(ctx, x, y, (m.r[i] ?? 0.2) * sc, col);
      vec(ctx, x, y, (m.vx[i] ?? 0) * sc * 0.25, -(m.vy[i] ?? 0) * sc * 0.25, col);
    });
    label(ctx, L(isAr, 'تصادم في بعدين على سطح أفقي', 'Two-dimensional collision on a flat table'), w / 2, 16, { size: 13, align: 'center', color: '#475569' });
    label(ctx, L(isAr, 'e = 1 مرن تماماً، e = 0 يلتصق الجسمان', 'e = 1 is fully elastic, e = 0 means they stick'), w / 2, h - 14, { size: 12, align: 'center', color: '#64748b' });
  },
};
