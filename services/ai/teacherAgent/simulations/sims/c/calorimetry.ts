import type { DrawCtx, Params, SimModel, SimModule } from '../../types';
import { card, clamp, K, label, ro, pick, jar } from './kit';
import { num } from '../util';

const C = 4.18; // J/(g K), water
const T0 = 20;

function read(p: Params) {
  return { mass: clamp(num(p, 'mass', 200), 50, 500), heat: clamp(num(p, 'heat', 5), 0, 20) };
}

function rise(mass: number, heatKJ: number): number {
  return (heatKJ * 1000) / (mass * C);
}

function create(p: Params): SimModel {
  const v = read(p);
  const dT = rise(v.mass, v.heat);
  return {
    step() {
      /* static */
    },
    readouts() {
      return [
        ro('dT', 'ارتفاع الحرارة', 'Temperature rise', dT, '°C', 1),
        ro('Tf', 'الحرارة النهائية (تقريبا)', 'Final temperature (approx.)', T0 + dT, '°C', 1),
        ro('q', 'الحرارة المنتقلة للماء', 'Heat transferred to water', v.heat, 'kJ', 1),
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
    card(d, t('المسعر: q = m × c × ΔT', 'Calorimeter: q = m × c × ΔT'));
    const Tf = T0 + rise(v.mass, v.heat);
    const f = clamp((Tf - T0) / 100, 0, 1);
    const col = `rgb(${Math.round(37 + (220 - 37) * f)},${Math.round(99 + (38 - 99) * f)},${Math.round(235 + (38 - 235) * f)})`;
    jar(ctx, w * 0.12, 80, w * 0.38, h * 0.55, 0.9, col);
    jar(ctx, w * 0.66, 80, 16, h * 0.55, clamp(Tf / 120, 0, 1), K.red);
    label(ctx, `${Tf.toFixed(1)} °C`, w * 0.66 + 8, 70, { size: 12, align: 'center', weight: 700 });
    label(ctx, t(`الكتلة ${v.mass.toFixed(0)} g`, `Mass ${v.mass.toFixed(0)} g`), w * 0.31, h * 0.55 + 100, { size: 12, align: 'center' });
    label(ctx, t(`البداية ${T0} °C`, `Start ${T0} °C`), w * 0.31, h * 0.55 + 120, { size: 12, align: 'center', color: K.sub });
    label(ctx, t(`الطاقة ${v.heat.toFixed(1)} kJ`, `Energy ${v.heat.toFixed(1)} kJ`), w / 2, h - 36, { size: 13, weight: 700, align: 'center', color: K.violet });
    label(ctx, Tf >= 100 ? t('الماء سيغلي عند هذه الكمية', 'Water would boil at this energy') : t('الماء لم يصل لدرجة الغليان', 'Water has not reached boiling'), w / 2, h - 16, { size: 11, color: Tf >= 100 ? K.red : K.sub, align: 'center' });
  },
} satisfies SimModule;
