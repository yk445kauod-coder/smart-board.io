import type { DrawCtx, Params, Readout, SimModel, SimModule } from '../../types';
import { num } from '../util';
import { ORANGE, L, R, clamp, label, paper, rect } from './kit';

const MATERIALS = [
  { ar: 'حديد', en: 'Steel', a: 12e-6 },
  { ar: 'ألومنيوم', en: 'Aluminium', a: 23e-6 },
  { ar: 'زجاج', en: 'Glass', a: 9e-6 },
];

interface TE extends SimModel {
  L0: number;
  a: number;
  dT: number;
  mat: number;
}

function create(p: Params): SimModel {
  const mat = Math.round(clamp(num(p, 'material', 0), 0, 2));
  const s: TE = {
    L0: clamp(num(p, 'length', 1), 0.5, 2),
    a: MATERIALS[mat]?.a ?? 12e-6,
    dT: clamp(num(p, 'deltaT', 50), 0, 200),
    mat,
    step() {},
    readouts(): Readout[] {
      const dL = s.L0 * s.a * s.dT;
      return [
        R('dL', 'الزيادة في الطول', 'Change in length', dL * 1000, 'mm', 2),
        R('L', 'الطول الجديد', 'New length', s.L0 + dL, 'm', 4),
        R('a', 'معامل التمدد الطولي', 'Linear expansion coefficient', s.a * 1e6, '×10⁻⁶/°C', 0),
      ];
    },
  };
  return s;
}

export default {
  animated: false,
  create,
  draw(d: DrawCtx, model: SimModel) {
    const m = model as TE;
    const { ctx, w, h, isAr } = d;
    paper(ctx, w, h);
    const dL = m.L0 * m.a * m.dT;
    const scale = (w * 0.7) / 2.2;
    const x0 = w * 0.15;
    const y = h * 0.45;
    const rh = h * 0.12;
    rect(ctx, x0 - 10, y - rh * 1.6, 8, rh * 3.2, 2, '#64748b');
    rect(ctx, x0, y - rh / 2, m.L0 * scale, rh, 3, ORANGE);
    const x1 = x0 + m.L0 * scale;
    rect(ctx, x1, y - rh / 2, dL * scale, rh, 3, '#ef4444');
    label(ctx, L(isAr, 'الطول الأصلي', 'Original length'), x0 + (m.L0 * scale) / 2, y + rh * 1.2, { size: 12, align: 'center', color: '#334155' });
    label(ctx, L(isAr, 'الزيادة', 'Expansion'), x1 + (dL * scale) / 2, y - rh * 1.2, { size: 12, align: 'center', color: '#b91c1c' });
    const name = MATERIALS[m.mat ?? 0];
    label(ctx, `${L(isAr, 'المادة', 'Material')}: ${name ? L(isAr, name.ar, name.en) : ''}   ΔT = ${m.dT.toFixed(0)}°C`, w / 2, h * 0.16, { size: 13, align: 'center', color: '#334155' });
    label(ctx, L(isAr, 'ΔL = L₀ · α · ΔT', 'ΔL = L₀ · α · ΔT'), w / 2, h * 0.82, { size: 14, align: 'center', color: '#0f172a' });
  },
};
