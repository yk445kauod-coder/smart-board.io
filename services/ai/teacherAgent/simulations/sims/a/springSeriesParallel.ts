import type { DrawCtx, Params, Readout, SimModel, SimModule } from '../../types';
import { num } from '../util';
import { BLUE, ORANGE, L, R, clamp, coil, label, line, paper, rect } from './kit';

interface SP extends SimModel {
  k1: number;
  k2: number;
  F: number;
}

function create(p: Params): SimModel {
  const s: SP = {
    k1: clamp(num(p, 'k1', 40), 5, 200),
    k2: clamp(num(p, 'k2', 80), 5, 200),
    F: clamp(num(p, 'load', 10), 0, 50),
    step() {},
    readouts(): Readout[] {
      const ks = (s.k1 * s.k2) / (s.k1 + s.k2);
      const kp = s.k1 + s.k2;
      return [
        R('ks', 'الثابت المكافئ (توالي)', 'Equivalent constant (series)', ks, 'N/m', 1),
        R('kp', 'الثابت المكافئ (توازي)', 'Equivalent constant (parallel)', kp, 'N/m', 1),
        R('xs', 'الاستطالة في التوالي', 'Stretch in series', s.F / ks, 'm', 3),
        R('xp', 'الاستطالة في التوازي', 'Stretch in parallel', s.F / kp, 'm', 3),
      ];
    },
  };
  return s;
}

export default {
  animated: false,
  create,
  draw(d: DrawCtx, model: SimModel) {
    const m = model as SP;
    const { ctx, w, h, isAr } = d;
    paper(ctx, w, h);
    const ks = (m.k1 * m.k2) / (m.k1 + m.k2);
    const kp = m.k1 + m.k2;
    // Display-only stretch: longer coils for a larger extension.
    const xs = (m.F / ks) * 200;
    const xp = (m.F / kp) * 200;
    const top = h * 0.42;
    // Left half: series (one spring after the other).
    const sx = w * 0.06;
    const seg1 = 70 + Math.min(50, xs * 0.3);
    const seg2 = 70 + Math.min(50, xs * 0.2);
    line(ctx, [[sx - 10, top - 40], [sx - 10, top + 40]], '#475569', 3);
    coil(ctx, sx, top, sx + seg1, top, 10, 7, BLUE, 2.5);
    coil(ctx, sx + seg1, top, sx + seg1 + seg2, top, 10, 7, ORANGE, 2.5);
    rect(ctx, sx + seg1 + seg2, top - 20, 12, 40, 3, '#334155');
    label(ctx, L(isAr, 'توالي', 'Series'), sx + (seg1 + seg2) / 2, h * 0.22, { size: 14, align: 'center', color: '#334155' });
    // Right half: parallel (both springs share the load).
    const px = w * 0.56;
    const y1 = top - 40;
    const y2 = top + 40;
    const len = 110 + Math.min(50, xp * 0.3);
    const r1 = px;
    const r2 = px + 30 + len;
    line(ctx, [[r1, y1 - 10], [r2, y1 - 10], [r2, y2 + 10], [r1, y2 + 10]], '#475569', 3);
    line(ctx, [[r1, y1], [r1, y2]], '#475569', 3);
    coil(ctx, r1 + 15, y1, r2 - 15, y1, 8, 6, BLUE, 2.5);
    coil(ctx, r1 + 15, y2, r2 - 15, y2, 8, 6, ORANGE, 2.5);
    label(ctx, L(isAr, 'توازي', 'Parallel'), (r1 + r2) / 2, h * 0.22, { size: 14, align: 'center', color: '#334155' });
    label(ctx, L(isAr, 'نفس الحمل: التوالي يطيل أكثر', 'Same load: series stretches more'), w / 2, h - 14, { size: 12, align: 'center', color: '#64748b' });
  },
};
