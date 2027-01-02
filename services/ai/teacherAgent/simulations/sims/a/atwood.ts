import type { DrawCtx, Params, Readout, SimModel, SimModule } from '../../types';
import { integrate } from '../../core/integrate';
import { num } from '../util';
import { BLUE, ORANGE, L, R, blockSq, clamp, dot, ground, label, line, paper, rect } from './kit';

const G = 9.8;
const LIMIT = 1.8;
const L0 = 2.0;

interface AtModel extends SimModel {
  s: number;
  v: number;
  a: number;
  m1: number;
  m2: number;
  meff: number;
  landed: boolean;
}

function create(p: Params): SimModel {
  const m1 = clamp(num(p, 'm1', 3), 0.5, 10);
  const m2 = clamp(num(p, 'm2', 4), 0.5, 10);
  const mp = clamp(num(p, 'pulley', 0.5), 0, 5);
  const meff = m1 + m2 + 0.5 * mp;
  const a0 = ((m2 - m1) * G) / meff;
  const m: AtModel = {
    s: 0,
    v: 0,
    a: a0,
    m1,
    m2,
    meff,
    landed: false,
    step(dt: number) {
      if (m.landed) return;
      const y = integrate(0, [m.s, m.v], dt, dt, (_t, q) => [q[1] ?? 0, a0]);
      m.s = y[0] ?? 0;
      m.v = y[1] ?? 0;
      m.a = a0;
      if (m.s >= LIMIT) {
        m.s = LIMIT;
        m.v = 0;
        m.landed = true;
      }
    },
    readouts(): Readout[] {
      const E = 0.5 * m.meff * m.v * m.v - (m.m2 - m.m1) * G * m.s;
      return [
        R('a', 'التسارع', 'Acceleration', m.a, 'm/s²', 2),
        R('v', 'السرعة', 'Speed', m.v, 'm/s', 2),
        R('T1', 'شد الحبل الأيسر', 'Left rope tension', m.m1 * (G + m.a), 'N', 1),
        R('T2', 'شد الحبل الأيمن', 'Right rope tension', m.m2 * (G - m.a), 'N', 1),
        R('E', 'الطاقة الكلية', 'Total energy', E, 'J', 2),
      ];
    },
  };
  return m;
}

export default {
  animated: true,
  create,
  draw(d: DrawCtx, model: SimModel) {
    const m = model as AtModel;
    const { ctx, w, h, isAr } = d;
    paper(ctx, w, h);
    const top = h * 0.1;
    const floor = h * 0.92;
    const cx = w * 0.5;
    const yP = top + 30;
    const pxm = (floor - yP - 60) / (L0 + LIMIT);
    const s1 = 34 + 4 * Math.sqrt(m.m1);
    const s2 = 34 + 4 * Math.sqrt(m.m2);
    const y1 = yP + (L0 - m.s) * pxm;
    const y2 = yP + (L0 + m.s) * pxm;
    ground(ctx, w * 0.1, w * 0.9, floor);
    rect(ctx, cx - 70, top - 8, 140, 12, 3, '#94a3b8');
    line(ctx, [[cx - 26, top + 4], [cx - 26, y1 - s1 / 2]], '#475569', 2);
    line(ctx, [[cx + 26, top + 4], [cx + 26, y2 - s2 / 2]], '#475569', 2);
    ctx.beginPath();
    ctx.arc(cx, yP, 26, 0, Math.PI * 2);
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 3;
    ctx.stroke();
    dot(ctx, cx, yP, 4, '#475569');
    blockSq(ctx, cx - 26, y1, s1, BLUE, `${m.m1} kg`);
    blockSq(ctx, cx + 26, y2, s2, ORANGE, `${m.m2} kg`);
    label(ctx, L(isAr, 'آلة أتوود', 'Atwood machine'), 14, 18, { size: 13, color: '#475569' });
    label(ctx, L(isAr, 'البكرة لها كتلة وتدور', 'The pulley has mass and turns'), w - 14, 18, { size: 12, color: '#64748b', align: 'right' });
    if (m.landed) label(ctx, L(isAr, 'وصل الحمل لأسفل', 'The heavier block reached the bottom'), w / 2, h * 0.04 + 40, { size: 12, color: '#64748b', align: 'center' });
  },
};
