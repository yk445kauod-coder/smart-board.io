import type { DrawCtx, Params, SimModel, SimModule } from '../../types';
import { card, clamp, K, label, ro, pick, plot, seg, dot } from './kit';
import { num } from '../util';

const DH = 40700; // J/mol, water vaporisation
const RG = 8.314;
const TB0 = 373.15;

/** Vapour pressure in atm (Clausius-Clapeyron) at tC in °C. */
function psat(tC: number): number {
  return Math.exp((DH / RG) * (1 / TB0 - 1 / (tC + 273.15)));
}

function boilC(P: number): number {
  return 1 / (1 / TB0 - (RG * Math.log(P)) / DH) - 273.15;
}

/** 0 = solid, 1 = liquid, 2 = gas. */
function phaseAt(tC: number, P: number): number {
  if (P < psat(tC)) return 2;
  return tC < 0 ? 0 : 1;
}

function read(p: Params) {
  return { T: clamp(num(p, 'temp', 25), -20, 150), P: clamp(num(p, 'pressure', 1), 0.1, 5) };
}

function create(p: Params): SimModel {
  const v = read(p);
  return {
    step() {
      /* static */
    },
    readouts() {
      return [
        ro('boil', 'درجة الغليان عند هذا الضغط', 'Boiling point at this pressure', boilC(v.P), '°C', 1),
        ro('psat', 'ضغط بخار الماء عند هذه الحرارة', 'Water vapour pressure at this temperature', psat(v.T), 'atm', 3),
        ro('phase', 'الطور (0 صلب، 1 سائل، 2 غاز)', 'Phase (0 solid, 1 liquid, 2 gas)', phaseAt(v.T, v.P), '', 0),
      ];
    },
  };
}

export default {
  animated: false,
  create,
  draw(d: DrawCtx, _model: SimModel, params: Params) {
    const { ctx, w, h } = d;
    const t = pick(d);
    const v = read(params);
    card(d, t('مخطط الأطوار للماء', 'Water phase diagram'));
    const pl = plot(ctx, [70, 70, w - 26, h - 80], [-20, 150], [0, 5], t('الحرارة (°C)', 'Temperature (°C)'), t('الضغط (atm)', 'Pressure (atm)'));
    const curve: number[][] = [];
    for (let tc = 0; tc <= 150; tc += 2) {
      const P = psat(tc);
      if (P <= 5) curve.push([pl.X(tc), pl.Y(P)]);
    }
    seg(ctx, curve, K.blue, 2.5);
    seg(ctx, [[pl.X(0), pl.Y(0)], [pl.X(0), pl.Y(5)]], K.teal, 2, [5, 4]);
    label(ctx, t('صلب', 'Solid'), pl.X(-16), pl.Y(4.3), { size: 12, weight: 700, color: K.teal });
    label(ctx, t('سائل', 'Liquid'), pl.X(60), pl.Y(4.3), { size: 12, weight: 700, color: K.blue });
    label(ctx, t('غاز', 'Gas'), pl.X(110), pl.Y(0.6), { size: 12, weight: 700, color: K.violet });
    const ph = phaseAt(v.T, v.P);
    const phaseName = [t('صلب', 'Solid'), t('سائل', 'Liquid'), t('غاز', 'Gas')][ph] ?? '';
    dot(ctx, pl.X(v.T), pl.Y(v.P), 6, K.red, '#ffffff');
    label(ctx, phaseName, pl.X(v.T) + 10, pl.Y(v.P) - 12, { size: 12, weight: 700, color: K.red });
    label(ctx, t('التقريب: بدون نقطة الثلاثي', 'Approximate: triple point not shown'), w / 2, h - 16, { size: 10, color: K.sub, align: 'center' });
  },
} satisfies SimModule;
