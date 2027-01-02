import type { DrawCtx, Params, SimModel, SimModule } from '../../types';
import { card, clamp, K, label, ro, pick, plot, seg } from './kit';
import { num } from '../util';

function read(p: Params) {
  return { ea: clamp(num(p, 'ea', 80), 20, 200), dh: clamp(num(p, 'dh', -60), -150, 150) };
}

/** Smooth energy along the reaction path; x in [0, 1], peak at x = 0.5. */
function profile(ea: number, dh: number, x: number): number {
  if (x <= 0.5) return (ea * (1 - Math.cos(Math.PI * (x / 0.5)))) / 2;
  return ea + ((dh - ea) * (1 - Math.cos(Math.PI * ((x - 0.5) / 0.5)))) / 2;
}

function create(p: Params): SimModel {
  const v = read(p);
  return {
    step() {
      /* static */
    },
    readouts() {
      return [
        ro('ea', 'طاقة التنشيط (الحاجز)', 'Activation energy (barrier)', v.ea, 'kJ/mol', 0),
        ro('dh', 'التغير في الحرارة ΔH', 'Enthalpy change ΔH', v.dh, 'kJ/mol', 0),
        ro('rev', 'حاجز التفاعل العكسي', 'Reverse barrier', v.ea - v.dh, 'kJ/mol', 0),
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
    card(d, t('مخطط طاقة التفاعل', 'Reaction energy profile'));
    const lo = Math.min(0, v.dh) - 20;
    const hi = Math.max(v.ea, 0) + 20;
    const pl = plot(ctx, [70, 70, w - 26, h - 80], [0, 1], [lo, hi], t('مسار التفاعل', 'Reaction progress'), t('الطاقة (kJ/mol)', 'Energy (kJ/mol)'));
    const pts: number[][] = [];
    for (let i = 0; i <= 80; i++) {
      const x = i / 80;
      pts.push([pl.X(x), pl.Y(profile(v.ea, v.dh, x))]);
    }
    seg(ctx, pts, K.violet, 3);
    seg(ctx, [[pl.X(0), pl.Y(0)], [pl.X(0.12), pl.Y(0)]], K.blue, 3);
    seg(ctx, [[pl.X(0.88), pl.Y(v.dh)], [pl.X(1), pl.Y(v.dh)]], K.green, 3);
    label(ctx, t('المتفاعلات', 'Reactants'), pl.X(0.02), pl.Y(0) - 12, { size: 11, color: K.blue });
    label(ctx, t('النواتج', 'Products'), pl.X(0.78), pl.Y(v.dh) + (v.dh < 0 ? 16 : -12), { size: 11, color: K.green });
    label(ctx, t('الحاجز = Ea', 'Barrier = Ea'), pl.X(0.5), pl.Y(v.ea) - 12, { size: 12, color: K.red, align: 'center' });
    label(ctx, v.dh < 0 ? t('تفاعل طارد للحرارة (ΔH < 0)', 'Exothermic (ΔH < 0)') : t('تفاعل ماص للحرارة (ΔH > 0)', 'Endothermic (ΔH > 0)'), w / 2, h - 18, { size: 12, color: K.sub, align: 'center' });
  },
} satisfies SimModule;
