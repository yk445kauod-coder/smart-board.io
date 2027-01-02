import type { DrawCtx, Params, Readout, SimModel, SimModule } from '../../types';
import { num } from '../util';
import { BLUE, GREEN, ORANGE, L, R, type Pt, clamp, dot, label, line, paper, rect, vec } from './kit';

const WIDTH = 60;

interface RC extends SimModel {
  x: number;
  y: number;
  t: number;
  vx: number;
  vy: number;
  u: number;
  c: number;
  th: number;
  trail: Pt[];
}

function create(p: Params): SimModel {
  const u = clamp(num(p, 'boat', 3), 1, 5);
  const c = clamp(num(p, 'current', 1.5), 0, 4);
  const th = (clamp(num(p, 'heading', 20), -60, 60) * Math.PI) / 180;
  const s: RC = {
    x: 0,
    y: 0,
    t: 0,
    u,
    c,
    th,
    vy: u * Math.cos(th),
    vx: c - u * Math.sin(th),
    trail: [[0, 0]],
    step(dt: number) {
      if (s.y >= WIDTH) return;
      s.t += dt;
      s.x += s.vx * dt;
      s.y = Math.min(WIDTH, s.y + s.vy * dt);
      s.trail.push([s.x, s.y]);
      if (s.trail.length > 2000) s.trail.splice(0, 1);
    },
    readouts(): Readout[] {
      const tc = WIDTH / s.vy;
      return [
        R('tc', 'زمن العبور', 'Crossing time', tc, 's', 1),
        R('drift', 'الانجراف مع التيار', 'Drift downstream', s.vx * tc, 'm', 1),
        R('sp', 'السرعة المحصلة للقارب', 'Boat resultant speed', Math.hypot(s.vx, s.vy), 'm/s', 2),
        R('best', 'أفضل اتجاه للعبور المستقيم', 'Heading for a straight crossing', u > c ? (Math.asin(c / u) * 180) / Math.PI : 90, '°', 1),
      ];
    },
  };
  return s;
}

export default {
  animated: true,
  create,
  draw(d: DrawCtx, model: SimModel) {
    const m = model as RC;
    const { ctx, w, h, isAr } = d;
    paper(ctx, w, h);
    const top = h * 0.16;
    const bottom = h * 0.84;
    const xSpan = Math.max(80, Math.abs(m.x) * 1.2 + 20);
    const x0 = w * 0.08;
    const X = (x: number) => x0 + ((x + 10) / (xSpan + 10)) * (w * 0.86);
    const Y = (y: number) => bottom - (y / WIDTH) * (bottom - top);
    rect(ctx, x0, top, w * 0.86, bottom - top, 4, '#dbeafe');
    line(ctx, [[x0, top], [x0 + w * 0.86, top]], '#64748b', 3);
    line(ctx, [[x0, bottom], [x0 + w * 0.86, bottom]], '#64748b', 3);
    const tgt = X(0);
    line(ctx, [[tgt, bottom], [tgt, bottom + 6]], '#475569', 2);
    line(ctx, m.trail.map(([x, y]) => [X(x), Y(y)] as Pt), GREEN, 2.5);
    dot(ctx, X(m.x), Y(m.y), 8, ORANGE);
    const sc = 12;
    vec(ctx, w * 0.12, h * 0.5, m.c * sc, 0, BLUE);
    label(ctx, L(isAr, 'التيار', 'Current'), w * 0.12, h * 0.5 - 12, { size: 12, color: BLUE });
    label(ctx, L(isAr, 'الضفة الأخرى', 'Far bank'), w / 2, top - 12, { size: 12, align: 'center', color: '#475569' });
    label(ctx, L(isAr, 'نقطة الوصول المباشر', 'Straight-across target'), Math.min(Math.max(tgt, w * 0.25), w * 0.75), bottom + 18, { size: 12, align: 'center', color: '#475569' });
    label(ctx, L(isAr, 'مسار القارب (أخضر)', 'Boat path (green)'), w / 2, h - 14, { size: 12, align: 'center', color: '#64748b' });
  },
};
