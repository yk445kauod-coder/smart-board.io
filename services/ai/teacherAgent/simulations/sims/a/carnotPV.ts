import type { DrawCtx, Params, Readout, SimModel, SimModule } from '../../types';
import { num } from '../util';
import { BLUE, ORANGE, GREEN, L, R, type Pt, axes, clamp, dot, label, line, paper } from './kit';

const GAMMA = 5 / 3;
const NR = 8.314;

interface CP extends SimModel {
  Th: number;
  Tc: number;
  Va: number;
  Vb: number;
  Vc: number;
  Vd: number;
  Pa: number;
}

function create(p: Params): SimModel {
  const Th = clamp(num(p, 'hotTemp', 600), 300, 900);
  const Tc = clamp(num(p, 'coldTemp', 300), 200, Th - 50);
  const Va = 1;
  const Vb = 2;
  const ratio = Math.pow(Th / Tc, 1 / (GAMMA - 1));
  const s: CP = {
    Th,
    Tc,
    Va,
    Vb,
    Vc: Vb * ratio,
    Vd: Va * ratio,
    Pa: NR * Th / Va,
    step() {},
    readouts(): Readout[] {
      const qh = NR * Th * Math.log(s.Vb / s.Va);
      const qc = NR * Tc * Math.log(s.Vc / s.Vd);
      return [
        R('eff', 'كفاءة الدورة', 'Cycle efficiency', (1 - Tc / Th) * 100, '%', 1),
        R('qh', 'الحرارة الممتصة من المصدر الساخن', 'Heat absorbed from hot source', qh, 'J', 1),
        R('qc', 'الحرارة المطروحة للمصدر البارد', 'Heat released to cold sink', qc, 'J', 1),
        R('w', 'الشغل الصافي', 'Net work', qh - qc, 'J', 1),
      ];
    },
  };
  return s;
}

export default {
  animated: false,
  create,
  draw(d: DrawCtx, model: SimModel) {
    const m = model as CP;
    const { ctx, w, h, isAr } = d;
    paper(ctx, w, h);
    const xmax = m.Vc * 1.15;
    const pmax = (NR * m.Th) / m.Va * 1.15;
    const f = axes(ctx, w * 0.14, h * 0.12, w * 0.8, h * 0.7, [0, xmax], [0, pmax], L(isAr, 'الحجم V', 'Volume V'), L(isAr, 'الضغط P', 'Pressure P'));
    const iso = (T: number, v1: number, v2: number): Pt[] => {
      const pts: Pt[] = [];
      for (let i = 0; i <= 40; i++) {
        const v = v1 + ((v2 - v1) * i) / 40;
        pts.push([f.X(v), f.Y((NR * T) / v)]);
      }
      return pts;
    };
    const adi = (v1: number, p1: number, v2: number): Pt[] => {
      const pts: Pt[] = [];
      for (let i = 0; i <= 40; i++) {
        const v = v1 + ((v2 - v1) * i) / 40;
        pts.push([f.X(v), f.Y(p1 * Math.pow(v1 / v, GAMMA))]);
      }
      return pts;
    };
    const pA = (NR * m.Th) / m.Va;
    const pB = (NR * m.Th) / m.Vb;
    const pC = (NR * m.Tc) / m.Vc;
    const pD = (NR * m.Tc) / m.Vd;
    line(ctx, iso(m.Th, m.Va, m.Vb), ORANGE, 2.5);
    line(ctx, adi(m.Vb, pB, m.Vc), GREEN, 2.5);
    line(ctx, iso(m.Tc, m.Vc, m.Vd), BLUE, 2.5);
    line(ctx, adi(m.Vd, pD, m.Va), GREEN, 2.5);
    const corners: [number, number, string][] = [[m.Va, pA, 'A'], [m.Vb, pB, 'B'], [m.Vc, pC, 'C'], [m.Vd, pD, 'D']];
    corners.forEach(([v, p, name]) => {
      dot(ctx, f.X(v), f.Y(p), 5, '#0f172a');
      label(ctx, name, f.X(v) + 8, f.Y(p) - 10, { size: 12, align: 'left', color: '#0f172a' });
    });
    label(ctx, L(isAr, 'برتقالي: تمدد متساوي الحرارة عند Th', 'Orange: isothermal expansion at Th'), w / 2, 16, { size: 12, align: 'center', color: '#b45309' });
    label(ctx, L(isAr, 'أزرق: ضغط متساوي الحرارة عند Tc  |  أخضر: منحنيات أديباتية', 'Blue: isothermal compression at Tc  |  Green: adiabatic curves'), w / 2, h - 14, { size: 12, align: 'center', color: '#64748b' });
  },
};
