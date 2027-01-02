import type { DrawCtx, Params, SimModel, SimModule } from '../../types';
import { card, clamp, K, dot, fmt, label, ro, seg } from './kit';
import { num } from '../util';

// Units: lengths in arbitrary units (≈ 10 fm), energies in MeV. Force from a nucleus at origin.
// a = K·r / (r² + ε)^{3/2} with K = Z·0.05 (repulsive).
const EPS = 0.01;
const START = -30;
const END = 32;

interface RF extends SimModel {
  t: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  K: number;
  E: number;
  b: number;
  trail: number[][];
  restarts: number;
}

function accel(x: number, y: number, K: number): [number, number] {
  const r2 = x * x + y * y + EPS;
  const f = K / Math.pow(r2, 1.5);
  return [f * x, f * y];
}

function reset(m: RF) {
  m.x = START;
  m.y = m.b;
  const v0 = Math.sqrt(2 * m.E);
  m.vx = v0;
  m.vy = 0;
  m.trail = [];
}

function create(p: Params): SimModel {
  const b = clamp(num(p, 'b', 3), 0.5, 10);
  const Z = clamp(num(p, 'Z', 79), 10, 100);
  const E = clamp(num(p, 'energy', 5), 1, 10);
  const m: RF = {
    t: 0,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    K: Z * 0.05,
    E,
    b,
    trail: [],
    restarts: 0,
    step(dt: number) {
      // Fixed sub-steps with RK4 for stability near the nucleus.
      const sub = 4;
      const h = dt / sub;
      for (let i = 0; i < sub; i++) {
        const k1v = accel(m.x, m.y, m.K);
        const k1x = [m.vx, m.vy];
        const x2 = m.x + (h / 2) * k1x[0];
        const y2 = m.y + (h / 2) * k1x[1];
        const k2v = accel(x2, y2, m.K);
        const k2x = [m.vx + (h / 2) * k1v[0], m.vy + (h / 2) * k1v[1]];
        const x3 = m.x + (h / 2) * k2x[0];
        const y3 = m.y + (h / 2) * k2x[1];
        const k3v = accel(x3, y3, m.K);
        const k3x = [m.vx + (h / 2) * k2v[0], m.vy + (h / 2) * k2v[1]];
        const x4 = m.x + h * k3x[0];
        const y4 = m.y + h * k3x[1];
        const k4v = accel(x4, y4, m.K);
        const k4x = [m.vx + h * k3v[0], m.vy + h * k3v[1]];
        m.x += (h / 6) * (k1x[0] + 2 * k2x[0] + 2 * k3x[0] + k4x[0]);
        m.y += (h / 6) * (k1x[1] + 2 * k2x[1] + 2 * k3x[1] + k4x[1]);
        m.vx += (h / 6) * (k1v[0] + 2 * k2v[0] + 2 * k3v[0] + k4v[0]);
        m.vy += (h / 6) * (k1v[1] + 2 * k2v[1] + 2 * k3v[1] + k4v[1]);
      }
      m.t += dt;
      m.trail.push([m.x, m.y]);
      if (m.trail.length > 600) m.trail.shift();
      if (m.x > END) {
        m.restarts++;
        reset(m);
        m.t = 0;
      }
    },
    readouts() {
      const theta = 2 * Math.atan(m.K / (2 * m.E * m.b));
      const deg = (theta * 180) / Math.PI;
      return [
        ro('theta', 'زاوية الانحراف المتوقعة', 'Predicted scattering angle', deg, '°', 1),
        ro('b', 'بعد المسار عن النواة', 'Impact parameter', m.b, 'u', 2),
        ro('E', 'طاقة الجسيم ألفا', 'Alpha energy', m.E, 'MeV', 1),
        ro('Z', 'عدد البروتونات في النواة', 'Nucleus charge Z', m.K / 0.05, '', 0),
      ];
    },
  };
  reset(m);
  return m;
}

export default {
  animated: true,
  create,
  draw(d: DrawCtx, model: SimModel) {
    const m = model as RF;
    const { ctx, w, h } = d;
    const t = (ar: string, en: string) => (d.isAr ? ar : en);
    card(d, t('تجربة رذرفورد (تشتت ألفا)', "Rutherford's alpha scattering"));
    const sx = (w - 40) / (END - START);
    const cx = 20 - START * sx;
    const cy = h / 2;
    const sy = sx;
    const X = (x: number) => cx + x * sx;
    const Y = (y: number) => cy - y * sy;
    // Nucleus.
    dot(ctx, X(0), Y(0), 10, K.red, '#ffffff');
    label(ctx, t('النواة', 'Nucleus'), X(0), Y(0) - 16, { size: 11, color: K.red, align: 'center', weight: 700 });
    // Guide: the initial straight path (dashed grey).
    seg(ctx, [[X(START), Y(m.b)], [X(0), Y(m.b)]], K.faint, 1, [4, 4]);
    // Trail of the alpha particle.
    const tr = m.trail.map(([x, y]) => [X(x), Y(y)]);
    if (tr.length > 1) seg(ctx, tr, K.violet, 2);
    dot(ctx, X(m.x), Y(m.y), 6, K.blue, '#ffffff');
    label(ctx, t('جسيم ألفا', 'Alpha particle'), X(m.x), Y(m.y) - 12, { size: 11, color: K.blue, align: 'center', weight: 700 });
    label(ctx, t(`بعد المسار b = ${fmt(m.b, 1)}  ·  الطاقة ${fmt(m.E, 1)} MeV`, `Impact b = ${fmt(m.b, 1)}  ·  energy ${fmt(m.E, 1)} MeV`), w / 2, h - 16, { size: 12, color: K.sub, align: 'center' });
  },
} satisfies SimModule;
