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
    const half = w / 2;
    const ks = (m.k1 * m.k2) / (m.k1 + m.k2);
    const kp = m.k1 + m.k2;
    // Left: series. Right: parallel. Stretch scaled for display only.
    const xs = (m.F / ks) * 200;
    const xp = (m.F / kp) * 200;
    const top = h * 0.3;
    // Series
    const sx = w * 0.1;
    line(ctx, [[sx, top - 30], [sx, top - 6]], '#475569', 3);
    const seg1 = 60 + Math.min(200, xs * 0.4);
    coil(ctx, sx, top, sx + seg1, top, 10, 7, BLUE, 2.5);
    const seg2 = 60 + Math.min(200, xs * 0.3);
    coil(ctx, sx + seg1 + 10, top, sx + seg1 + 10 + seg2, top, 10, 7, ORANGE, 2.5);
    rect(ctx, sx + seg1 + seg2 + 10, top - 18, 14, 36, 3, '#334155');
    label(ctx, L(isAr, 'توالي', 'Series'), sx + 60, h * 0.18, { size: 14, align: 'left', color: '#334155' });
    // Parallel
    const px = half + w * 0.05;
    const y1 = top - 40;
    const y2 = top + 40;
    line(ctx, [[px, y1 - 14], [px + 60, y1 - 14], [px + 60, y2 + 14], [px, y2 + 14]], '#475569', 3);
    const len = 140 + Math.min(120, xp * 0.5);
    coil(ctx, px + 60, y1, px + 60 + len, y1, 8, 6, BLUE, 2.5);
    coil(ctx, px + 60, y2, px + 60 + len, y2, 8, 6, ORANGE, 2.5);
    line(ctx, [[px + 60 + len, y1], [px + 80 + len, y1], [px + 80 + len, y2], [px + 60 + len, y2]], '#475569', 3);
    void xp;
    label(ctx, L(isAr, 'توازي', 'Parallel'), px + 60, h * 0.18, { size: 14, align: 'left', color: '#334155' });
    label(ctx, L(isAr, 'نفس الحمل: التوالي يطيل أكثر', 'Same load: series stretches more'), w / 2, h - 14, { size: 12, align: 'center', color: '#64748b' });
  },
};
