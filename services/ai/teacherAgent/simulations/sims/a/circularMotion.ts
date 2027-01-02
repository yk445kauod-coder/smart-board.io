import type { DrawCtx, Params, Readout, SimModel, SimModule } from '../../types';
import { num } from '../util';
import { BLUE, GREEN, ORANGE, L, R, clamp, dot, label, line, paper, vec } from './kit';

interface CM extends SimModel {
  th: number;
  r: number;
  v: number;
  m: number;
}

function create(p: Params): SimModel {
  const c: CM = {
    th: 0,
    r: clamp(num(p, 'radius', 1.5), 0.5, 3),
    v: clamp(num(p, 'speed', 4), 1, 10),
    m: clamp(num(p, 'mass', 0.5), 0.1, 2),
    step(dt: number) {
      c.th += (c.v / c.r) * dt;
    },
    readouts(): Readout[] {
      const ac = (c.v * c.v) / c.r;
      return [
        R('T', 'زمن الدورة', 'Period', (2 * Math.PI * c.r) / c.v, 's', 2),
        R('w', 'السرعة الزاوية', 'Angular speed', c.v / c.r, 'rad/s', 2),
        R('ac', 'التسارع المركزي', 'Centripetal acceleration', ac, 'm/s²', 2),
        R('Fc', 'القوة المركزية', 'Centripetal force', c.m * ac, 'N', 2),
      ];
    },
  };
  return c;
}

export default {
  animated: true,
  create,
  draw(d: DrawCtx, model: SimModel) {
    const m = model as CM;
    const { ctx, w, h, isAr } = d;
    paper(ctx, w, h);
    const cx = w / 2;
    const cy = h * 0.52;
    const R0 = Math.min(w, h) * 0.34;
    const rad = (m.r / 3) * R0;
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.setLineDash([6, 6]);
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.setLineDash([]);
    const bx = cx + rad * Math.cos(m.th);
    const by = cy + rad * Math.sin(m.th);
    line(ctx, [[cx, cy], [bx, by]], '#475569', 1.5, [4, 4]);
    dot(ctx, cx, cy, 4, '#475569');
    const tx = -Math.sin(m.th);
    const ty = Math.cos(m.th);
    const sc = (w * 0.12) / 10;
    vec(ctx, bx, by, tx * m.v * sc, ty * m.v * sc, GREEN, L(isAr, 'v', 'v'));
    vec(ctx, bx, by, (cx - bx) * 0.35, (cy - by) * 0.35, ORANGE, L(isAr, 'F', 'F'));
    dot(ctx, bx, by, 12, BLUE);
    label(ctx, L(isAr, 'من أعلى: الجسم يدور على مسار دائري', 'Top view: the ball moves on a circle'), w / 2, 18, { size: 13, align: 'center', color: '#475569' });
    label(ctx, L(isAr, 'القوة تشد الجسم للمركز', 'The force pulls the ball to the centre'), w / 2, h - 16, { size: 12, align: 'center', color: '#64748b' });
  },
};
