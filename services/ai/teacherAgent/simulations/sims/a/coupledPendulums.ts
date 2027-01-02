import type { DrawCtx, Params, Readout, SimModel, SimModule } from '../../types';
import { integrate } from '../../core/integrate';
import { num } from '../util';
import { BLUE, ORANGE, L, R, clamp, coil, dot, label, line, paper } from './kit';

const LEN = 1;
const G = 9.8;

interface CP extends SimModel {
  t: number;
  k: number;
  ws: number;
  wa: number;
  y: number[];
}

function create(p: Params): SimModel {
  const k = clamp(num(p, 'coupling', 1), 0, 4);
  const th0 = (clamp(num(p, 'angle', 15), 5, 30) * Math.PI) / 180;
  const ws = Math.sqrt(G / LEN);
  const s: CP = {
    t: 0,
    k,
    ws,
    wa: Math.sqrt(G / LEN + 2 * k),
    y: [th0, 0, 0, 0],
    step(dt: number) {
      const q = s.y;
      const next = integrate(s.t, q, s.t + dt, dt, (_t, z) => {
        const a = -(G / LEN) * (z[0] ?? 0) + s.k * ((z[1] ?? 0) - (z[0] ?? 0));
        const b = -(G / LEN) * (z[1] ?? 0) + s.k * ((z[0] ?? 0) - (z[1] ?? 0));
        return [z[2] ?? 0, z[3] ?? 0, a, b];
      });
      s.y = next;
      s.t += dt;
    },
    readouts(): Readout[] {
      return [
        R('th1', 'زاوية البندول الأول', 'Angle of pendulum 1', ((s.y[0] ?? 0) * 180) / Math.PI, '°', 1),
        R('th2', 'زاوية البندول الثاني', 'Angle of pendulum 2', ((s.y[1] ?? 0) * 180) / Math.PI, '°', 1),
        R('fs', 'تردد الوضع المتماثل', 'In-phase mode frequency', s.ws / (2 * Math.PI), 'Hz', 3),
        R('fa', 'تردد الوضع المتعاكس', 'Out-of-phase mode frequency', s.wa / (2 * Math.PI), 'Hz', 3),
        R('fb', 'تردد تبادل الطاقة', 'Energy swap frequency', (s.wa - s.ws) / (2 * Math.PI), 'Hz', 3),
      ];
    },
  };
  return s;
}

export default {
  animated: true,
  create,
  draw(d: DrawCtx, model: SimModel) {
    const m = model as CP;
    const { ctx, w, h, isAr } = d;
    paper(ctx, w, h);
    const py = h * 0.14;
    const rod = h * 0.56;
    const sc = Math.min(rod, w * 0.25) / rod;
    const piv = [w * 0.36, w * 0.64];
    const th = [m.y[0] ?? 0, m.y[1] ?? 0];
    const bobs = piv.map((px, i) => [px + rod * sc * Math.sin(th[i] ?? 0), py + rod * Math.cos(th[i] ?? 0)] as [number, number]);
    piv.forEach((px, i) => {
      line(ctx, [[px, py], [bobs[i]?.[0] ?? px, bobs[i]?.[1] ?? py]], '#475569', 2);
      dot(ctx, px, py, 4, '#334155');
    });
    line(ctx, [[piv[0] ?? 0, py - 10], [piv[1] ?? 0, py - 10]], '#94a3b8', 4);
    const b0 = bobs[0] ?? [0, 0];
    const b1 = bobs[1] ?? [0, 0];
    coil(ctx, b0[0], b0[1], b1[0], b1[1], 6, 6, '#64748b', 1.5);
    dot(ctx, b0[0], b0[1], 16, BLUE);
    dot(ctx, b1[0], b1[1], 16, ORANGE);
    label(ctx, L(isAr, 'بندولان مربوطان بزنبرك', 'Two pendulums joined by a spring'), w / 2, 18, { size: 13, align: 'center', color: '#475569' });
    label(ctx, L(isAr, 'الطاقة تنتقل من بندول للآخر ثم ترجع', 'Energy passes from one pendulum to the other and back'), w / 2, h - 14, { size: 12, align: 'center', color: '#64748b' });
    void LEN;
  },
};
