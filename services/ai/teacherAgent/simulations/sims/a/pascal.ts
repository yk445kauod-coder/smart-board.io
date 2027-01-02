import type { DrawCtx, Params, Readout, SimModel, SimModule } from '../../types';
import { num } from '../util';
import { BLUE, ORANGE, L, R, clamp, label, line, paper, rect } from './kit';

const G = 9.8;

interface PS extends SimModel {
  a1: number;
  a2: number;
  f1: number;
  depth: number;
  rho: number;
}

function create(p: Params): SimModel {
  const s: PS = {
    a1: clamp(num(p, 'smallArea', 2), 0.5, 10),
    a2: clamp(num(p, 'bigArea', 20), 2, 100),
    f1: clamp(num(p, 'force', 50), 1, 300),
    depth: clamp(num(p, 'depth', 2), 0, 10),
    rho: clamp(num(p, 'density', 1000), 500, 1600),
    step() {},
    readouts(): Readout[] {
      const p1 = s.f1 / (s.a1 * 1e-4);
      const f2 = (s.f1 * s.a2) / s.a1;
      return [
        R('p1', 'الضغط تحت المكبس الصغير', 'Pressure under the small piston', p1 / 1000, 'kPa', 1),
        R('f2', 'القوة على المكبس الكبير', 'Force on the large piston', f2, 'N', 1),
        R('pd', 'ضغط السائل عند العمق', 'Fluid pressure at depth', (s.rho * G * s.depth) / 1000, 'kPa', 1),
        R('ratio', 'نسبة التضخيم', 'Force multiplication', s.a2 / s.a1, '×', 1),
      ];
    },
  };
  return s;
}

export default {
  animated: false,
  create,
  draw(d: DrawCtx, model: SimModel) {
    const m = model as PS;
    const { ctx, w, h, isAr } = d;
    paper(ctx, w, h);
    const base = h * 0.78;
    const wS = w * 0.14;
    const wB = w * 0.36;
    const xS = w * 0.1;
    const xB = w * 0.56;
    const top = h * 0.35;
    const hS = Math.min(h * 0.4, Math.max(8, 10 + Math.sqrt(m.a1) * 10));
    const hB = Math.min(h * 0.4, Math.max(8, 10 + Math.sqrt(m.a2) * 6));
    rect(ctx, xS, top, wS, base - top, 4, '#e2e8f0', '#94a3b8');
    rect(ctx, xB, top, wB, base - top, 4, '#e2e8f0', '#94a3b8');
    rect(ctx, xS + 6, top + 20, wS - 12, hS * 0.4, 3, BLUE);
    rect(ctx, xB + 6, top + 20, wB - 12, hB * 0.4, 3, ORANGE);
    line(ctx, [[xS, base], [xB + wB, base]], '#cbd5e1', 0);
    const fl = [xS, base - 50, xB + wB, base];
    rect(ctx, xS, base - 50, xB + wB - xS, 50, 0, 'rgba(147,197,253,0.35)');
    label(ctx, L(isAr, 'مكبس صغير', 'Small piston'), xS + wS / 2, top - 14, { size: 12, align: 'center', color: '#334155' });
    label(ctx, L(isAr, 'مكبس كبير', 'Large piston'), xB + wB / 2, top - 14, { size: 12, align: 'center', color: '#334155' });
    void fl;
    label(ctx, L(isAr, 'الضغط ينتقل بالتساوي في السائل (باسكال)', 'Pressure is transmitted equally through the fluid (Pascal)'), w / 2, h - 14, { size: 12, align: 'center', color: '#64748b' });
  },
};
