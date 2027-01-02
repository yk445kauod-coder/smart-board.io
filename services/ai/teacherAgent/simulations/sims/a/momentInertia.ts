import type { DrawCtx, Params, Readout, SimModel, SimModule } from '../../types';
import { num } from '../util';
import { BLUE, GREEN, ORANGE, L, R, clamp, dot, label, line, paper, poly } from './kit';

/** Rolling without slipping: a = g sin(θ) / (1 + k), where k = I / (m r²) is the shape factor. */
const K = [0.5, 1, 0.4];
const G = 9.8;
const LEN = 4;

interface MI extends SimModel {
  t: number;
  acc: number[];
}

function create(p: Params): SimModel {
  const th = (clamp(num(p, 'angle', 20), 5, 45) * Math.PI) / 180;
  const acc = K.map((k) => (G * Math.sin(th)) / (1 + k));
  const s: MI = {
    t: 0,
    acc,
    step(dt: number) {
      s.t += dt;
    },
    readouts(): Readout[] {
      const tb = Math.sqrt((2 * LEN) / (acc[0] ?? 1));
      return [
        R('a1', 'تسارع الأسطوانة المصمتة', 'Solid cylinder acceleration', acc[0] ?? 0, 'm/s²', 2),
        R('a2', 'تسارع الحلقة', 'Hoop acceleration', acc[1] ?? 0, 'm/s²', 2),
        R('a3', 'تسارع الكرة المصمتة', 'Solid sphere acceleration', acc[2] ?? 0, 'm/s²', 2),
        R('tb', 'زمن وصول الأسطوانة للأسفل', 'Cylinder time to the bottom', tb, 's', 2),
        R('k', 'عامل القصور الذاتي للأسطوانة', 'Inertia factor of the cylinder', K[0] ?? 0.5, '', 2),
      ];
    },
  };
  return s;
}

export default {
  animated: true,
  create,
  draw(d: DrawCtx, model: SimModel, params: Params) {
    const m = model as MI;
    const { ctx, w, h, isAr } = d;
    paper(ctx, w, h);
    const th = (clamp(num(params, 'angle', 20), 5, 45) * Math.PI) / 180;
    const tanT = Math.tan(th);
    const laneGap = h * 0.24;
    const names = [L(isAr, 'أسطوانة', 'Cylinder'), L(isAr, 'حلقة', 'Hoop'), L(isAr, 'كرة', 'Sphere')];
    const colors = [ORANGE, GREEN, BLUE];
    const run = Math.min(w * 0.78, (laneGap * 0.9) / Math.max(0.05, tanT));
    const x0 = w * 0.1;
    names.forEach((name, i) => {
      const y0 = h * 0.14 + i * laneGap;
      const x1 = x0 + run;
      const y1 = y0 + run * tanT;
      poly(ctx, [[x0, y0], [x1, y1], [x1, y1 + 8], [x0, y0 + 8]], '#e2e8f0', '#94a3b8');
      line(ctx, [[x0, y0], [x1, y1]], '#475569', 2);
      const f = Math.min(1, (0.5 * (m.acc[i] ?? 0) * m.t * m.t) / LEN);
      const px = x0 + run * f;
      const py = y0 + run * tanT * f - 14;
      dot(ctx, px, py, 14, colors[i] ?? BLUE);
      label(ctx, name, x0 - 4, y0 - 12, { size: 12, color: colors[i] ?? BLUE, align: 'left' });
    });
    label(ctx, L(isAr, 'الأجسام تتدحرج بدون انزلاق على نفس المنحدر', 'Objects roll without slipping on the same slope'), w / 2, 18, { size: 13, align: 'center', color: '#475569' });
    label(ctx, L(isAr, 'كلما زاد القصور الذاتي للدوران تأخر الوصول', 'More rotational inertia means arriving later'), w / 2, h - 14, { size: 12, align: 'center', color: '#64748b' });
  },
};
