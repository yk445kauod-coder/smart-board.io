import type { DrawCtx, Params, Readout, SimModel, SimModule } from '../../types';
import { num } from '../util';
import { BLUE, L, R, type Pt, clamp, label, line, paper, rect } from './kit';

const RHO = 1000;

interface BN extends SimModel {
  Q: number;
  A1: number;
  A2: number;
}

function create(p: Params): SimModel {
  const s: BN = {
    Q: clamp(num(p, 'flow', 0.01), 0.002, 0.05),
    A1: 0.01,
    A2: 0.01 / clamp(num(p, 'ratio', 2), 1, 4),
    step() {},
    readouts(): Readout[] {
      const v1 = s.Q / s.A1;
      const v2 = s.Q / s.A2;
      const dp = 0.5 * RHO * (v2 * v2 - v1 * v1);
      return [
        R('v1', 'السرعة في الجزء الواسع', 'Speed in the wide part', v1, 'm/s', 2),
        R('v2', 'السرعة في الجزء الضيق', 'Speed in the narrow part', v2, 'm/s', 2),
        R('dp', 'فرق الضغط', 'Pressure difference', dp / 1000, 'kPa', 2),
        R('p2', 'ضغط الجزء الضيق', 'Pressure in the narrow part', 0, 'kPa', 0),
      ];
    },
  };
  return s;
}

export default {
  animated: false,
  create,
  draw(d: DrawCtx, model: SimModel) {
    const m = model as BN;
    const { ctx, w, h, isAr } = d;
    paper(ctx, w, h);
    const v1 = m.Q / m.A1;
    const v2 = m.Q / m.A2;
    const pw = (0.5 * RHO * v1 * v1) / 1000;
    const pn = (0.5 * RHO * v2 * v2) / 1000;
    const x0 = w * 0.08;
    const x1 = w * 0.3;
    const x2 = w * 0.5;
    const x3 = w * 0.92;
    const yc = h * 0.5;
    const hw = h * 0.16;
    const hn = h * 0.05;
    const pipe: Pt[] = [[x0, yc - hw], [x1, yc - hw], [x2, yc - hn], [x3 - w * 0.05, yc - hn], [x3 - w * 0.05, yc + hn], [x2, yc + hn], [x1, yc + hw], [x0, yc + hw]];
    rect(ctx, x0, yc - hw, x1 - x0, 2 * hw, 0, '#dbeafe', '#64748b');
    line(ctx, pipe, '#64748b', 3);
    const manoY = h * 0.12;
    const bottom = h * 0.05;
    const colW = 14;
    const hWide = Math.min(h * 0.3, 20 + pw * 3);
    const hNar = Math.min(h * 0.3, 20 + pn * 3);
    rect(ctx, x0 + 20, manoY, colW, hWide, 2, BLUE);
    rect(ctx, x2 + 10, manoY, colW, hNar, 2, BLUE);
    line(ctx, [[x0 + 20, manoY + hWide], [x0 + 20, yc - hw]], BLUE, 2, [3, 3]);
    void bottom;
    label(ctx, L(isAr, 'جزء واسع: ضغط أعلى وسرعة أقل', 'Wide part: higher pressure, lower speed'), x0 + 30, h * 0.74, { size: 12, align: 'left', color: '#334155' });
    label(ctx, L(isAr, 'جزء ضيق: سرعة أعلى وضغط أقل', 'Narrow part: higher speed, lower pressure'), x2 + 20, h * 0.84, { size: 12, align: 'left', color: '#334155' });
    label(ctx, L(isAr, 'مانومترات تبين الضغط في كل جزء (برنولي)', 'Manometers show the pressure in each part (Bernoulli)'), w / 2, h - 14, { size: 12, align: 'center', color: '#64748b' });
  },
};
