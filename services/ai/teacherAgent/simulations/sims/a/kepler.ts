import type { DrawCtx, Params, Readout, SimModel, SimModule } from '../../types';
import { num } from '../util';
import { BLUE, ORANGE, L, R, type Pt, clamp, dot, label, line, paper, poly } from './kit';

/** Units: GM = 1, semi-major axis a = 1, so the period is 2π. */
const TAU = 2 * Math.PI;

interface KP extends SimModel {
  t: number;
  e: number;
  E: number;
  trail: Pt[];
}

function solveE(M: number, e: number): number {
  let E = M + e * Math.sin(M);
  for (let i = 0; i < 30; i++) {
    const f = E - e * Math.sin(E) - M;
    const d = 1 - e * Math.cos(E);
    E -= f / d;
  }
  return E;
}

function create(p: Params): SimModel {
  const e = clamp(num(p, 'ecc', 0.5), 0, 0.9);
  const m: KP = {
    t: 0,
    e,
    E: 0,
    trail: [],
    step(dt: number) {
      m.t += dt;
      const M = (TAU * m.t) % TAU;
      m.E = solveE(M, m.e);
      const x = Math.cos(m.E) - m.e;
      const y = Math.sqrt(1 - m.e * m.e) * Math.sin(m.E);
      m.trail.push([x, y]);
      if (m.trail.length > 600) m.trail.splice(0, 1);
    },
    readouts(): Readout[] {
      const r = 1 - m.e * Math.cos(m.E);
      const v = Math.sqrt(Math.max(0, 2 / r - 1));
      const M = (TAU * m.t) % TAU;
      return [
        R('T', 'الدورة المدارية', 'Orbital period', TAU, 's', 2),
        R('r', 'المسافة عن الشمس', 'Distance from the sun', r, 'a', 3),
        R('v', 'سرعة الكوكب', 'Planet speed', v, 'v/√(GM/a)', 3),
        R('M', 'الزاوية المتوسطة', 'Mean anomaly', (M * 180) / Math.PI, '°', 1),
        R('rp', 'أقرب نقطة', 'Perihelion distance', 1 - m.e, 'a', 2),
      ];
    },
  };
  return m;
}

export default {
  animated: true,
  create,
  draw(d: DrawCtx, model: SimModel) {
    const m = model as KP;
    const { ctx, w, h, isAr } = d;
    paper(ctx, w, h);
    const b = Math.sqrt(1 - m.e * m.e);
    const sc = Math.min((w * 0.8) / 2, (h * 0.6) / (2 * b));
    const cx = w / 2 - m.e * sc * 0.5;
    const cy = h * 0.5;
    const X = (x: number) => cx + x * sc;
    const Y = (y: number) => cy - y * sc;
    const ell: Pt[] = [];
    for (let i = 0; i <= 120; i++) {
      const a = (TAU * i) / 120;
      ell.push([X(Math.cos(a)), Y(b * Math.sin(a))]);
    }
    line(ctx, ell, '#94a3b8', 2);
    dot(ctx, X(0), Y(0), 10, ORANGE);
    line(ctx, m.trail.map(([x, y]) => [X(x), Y(y)] as Pt), BLUE, 2.5);
    const ex = Math.cos(m.E);
    const ey = b * Math.sin(m.E);
    dot(ctx, X(ex), Y(ey), 8, BLUE);
    label(ctx, L(isAr, 'الشمس', 'Sun'), X(0), Y(0) + 22, { size: 11, align: 'center', color: '#b45309' });
    label(ctx, L(isAr, 'مسار الكوكب حول الشمس (قانون كبلر الأول)', "Planet orbit around the sun (Kepler's first law)"), w / 2, 16, { size: 13, align: 'center', color: '#475569' });
    label(ctx, L(isAr, 'المساحات المتساوية تُمسح في أزمنة متساوية', 'Equal areas are swept in equal times'), w / 2, h - 14, { size: 12, align: 'center', color: '#64748b' });
  },
};
