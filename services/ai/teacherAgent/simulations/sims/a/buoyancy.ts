import type { DrawCtx, Params, Readout, SimModel, SimModule } from '../../types';
import { num } from '../util';
import { BLUE, ORANGE, L, R, clamp, label, paper, rect } from './kit';

const G = 9.8;

interface BY extends SimModel {
  rho: number;
  rf: number;
  V: number;
}

function create(p: Params): SimModel {
  const s: BY = {
    rho: clamp(num(p, 'objDensity', 600), 100, 3000),
    rf: clamp(num(p, 'fluidDensity', 1000), 500, 1600),
    V: clamp(num(p, 'volume', 2), 0.5, 10) / 1000,
    step() {},
    readouts(): Readout[] {
      const frac = Math.min(1, s.rho / s.rf);
      const fb = s.rf * s.V * G;
      const w = s.rho * s.V * G;
      return [
        R('frac', 'نسبة الغمر', 'Submerged fraction', frac * 100, '%', 0),
        R('fb', 'قوة الطفو', 'Buoyant force', fb, 'N', 2),
        R('w', 'الوزن', 'Weight', w, 'N', 2),
        R('net', 'المحصلة (+ لأعلى)', 'Net force (+ up)', fb - w, 'N', 2),
      ];
    },
  };
  return s;
}

export default {
  animated: false,
  create,
  draw(d: DrawCtx, model: SimModel) {
    const m = model as BY;
    const { ctx, w, h, isAr } = d;
    paper(ctx, w, h);
    const tankX = w * 0.25;
    const tankW = w * 0.5;
    const surf = h * 0.35;
    const bottom = h * 0.88;
    rect(ctx, tankX, surf, tankW, bottom - surf, 4, 'rgba(147,197,253,0.45)', '#60a5fa');
    const side = Math.min(tankW * 0.45, h * 0.3);
    const frac = Math.min(1, m.rho / m.rf);
    const top = surf - side * (1 - frac) ;
    const bx = tankX + tankW / 2 - side / 2;
    rect(ctx, bx, top, side, side, 4, ORANGE);
    label(ctx, L(isAr, 'جسم', 'Object'), tankX + tankW / 2, top + side / 2, { size: 13, align: 'center', color: '#ffffff' });
    label(ctx, L(isAr, 'سطح السائل', 'Fluid surface'), tankX + tankW + 8, surf, { size: 12, align: 'left', color: '#1e40af' });
    label(ctx, L(isAr, 'الماء', 'Fluid'), tankX + 10, bottom - 14, { size: 12, align: 'left', color: BLUE });
    label(ctx, L(isAr, 'الجسم يطفو إذا كانت كثافته أقل من السائل', 'An object floats if it is less dense than the fluid'), w / 2, h - 14, { size: 12, align: 'center', color: '#64748b' });
  },
};
