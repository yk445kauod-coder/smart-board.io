import type { DrawCtx, Params, Readout, SimModel, SimModule } from '../../types';
import { num } from '../util';
import { BLUE, ORANGE, GREEN, L, R, clamp, dot, label, paper, poly, rect, line } from './kit';

const G = 9.8;

interface Seesaw extends SimModel {
  m1: number;
  d1: number;
  m2: number;
  d2: number;
  tl: number;
  tr: number;
  net: number;
  angle: number;
  target: number;
}

function create(p: Params): SimModel {
  const m1 = clamp(num(p, 'm1', 4), 1, 10);
  const d1 = clamp(num(p, 'd1', 2), 0.5, 3);
  const m2 = clamp(num(p, 'm2', 3), 1, 10);
  const d2 = clamp(num(p, 'd2', 2), 0.5, 3);
  const tl = m1 * G * d1;
  const tr = m2 * G * d2;
  const net = tr - tl;
  const s: Seesaw = {
    m1,
    d1,
    m2,
    d2,
    tl,
    tr,
    net,
    angle: 0,
    target: clamp((net / (G * 12)) * 180 / Math.PI, -25, 25) * Math.PI / 180,
    step(dt: number) {
      s.angle += (s.target - s.angle) * Math.min(1, dt * 4);
    },
    readouts(): Readout[] {
      return [
        R('tl', 'العزم على اليسار', 'Torque on the left', s.tl, 'N·m', 1),
        R('tr', 'العزم على اليمين', 'Torque on the right', s.tr, 'N·m', 1),
        R('net', 'العزم المحصل', 'Net torque', s.net, 'N·m', 1),
        R('ang', 'زاوية الميل', 'Tilt angle', (s.angle * 180) / Math.PI, '°', 1),
      ];
    },
  };
  return s;
}

export default {
  animated: true,
  create,
  draw(d: DrawCtx, model: SimModel) {
    const m = model as Seesaw;
    const { ctx, w, h, isAr } = d;
    paper(ctx, w, h);
    const cx = w / 2;
    const py = h * 0.6;
    const k = Math.min(w * 0.3 / 3, 50);
    ctx.save();
    ctx.translate(cx, py);
    ctx.rotate(m.angle);
    rect(ctx, -3 * k - 8, -8, 6 * k + 16, 10, 4, '#a16207');
    line(ctx, [[-3 * k, -8], [3 * k, -8]], '#a16207', 2);
    const bl = -m.d1 * k;
    const br = m.d2 * k;
    const sl = 14 + 3 * Math.sqrt(m.m1);
    const sr = 14 + 3 * Math.sqrt(m.m2);
    rect(ctx, bl - sl / 2, -8 - sl, sl, sl, 4, BLUE);
    rect(ctx, br - sr / 2, -8 - sr, sr, sr, 4, ORANGE);
    ctx.restore();
    poly(ctx, [[cx, py - 2], [cx - 26, py + 60], [cx + 26, py + 60]], '#94a3b8');
    rect(ctx, cx - 70, py + 60, 140, 8, 3, '#475569');
    dot(ctx, cx, py - 2, 5, '#334155');
    label(ctx, `${m.m1} kg`, cx - m.d1 * k * Math.cos(m.angle) - 10, py - 60, { size: 12, color: BLUE, align: 'center' });
    label(ctx, `${m.m2} kg`, cx + m.d2 * k * Math.cos(m.angle) + 10, py - 60, { size: 12, color: ORANGE, align: 'center' });
    const mark = m.net === 0 ? L(isAr, 'متزن: العزمان متساويان', 'Balanced: the torques are equal') : m.net > 0 ? L(isAr, 'الجانب الأيمن ينزل', 'The right side goes down') : L(isAr, 'الجانب الأيسر ينزل', 'The left side goes down');
    label(ctx, mark, w / 2, 20, { size: 14, align: 'center', color: GREEN });
    label(ctx, L(isAr, 'العزم = الكتلة × g × المسافة من المحور', 'Torque = mass × g × distance from pivot'), w / 2, h - 14, { size: 12, align: 'center', color: '#64748b' });
  },
};
