import type { DrawCtx, Params, SimModel, SimModule } from '../../types';
import { card, clamp, K, fmt, label, plot, ro, seg } from './kit';
import { num } from '../util';

interface BT extends SimModel {
  t: number;
  f1: number;
  f2: number;
}

function create(p: Params): SimModel {
  const f1 = clamp(num(p, 'f1', 440), 200, 500);
  const f2 = clamp(num(p, 'f2', 446), 200, 500);
  const m: BT = {
    t: 0,
    f1,
    f2,
    step(dt: number) {
      m.t += dt;
    },
    readouts() {
      const fb = Math.abs(f1 - f2);
      return [
        ro('f1', 'التردد الأول', 'First frequency', f1, 'Hz', 0),
        ro('f2', 'التردد الثاني', 'Second frequency', f2, 'Hz', 0),
        ro('beat', 'تردد النبضات', 'Beat frequency |f1 − f2|', fb, 'Hz', 1),
        ro('period', 'زمن النبضة الواحدة', 'Time per beat', fb > 0 ? 1 / fb : 0, 's', 3),
      ];
    },
  };
  return m;
}

export default {
  animated: true,
  create,
  draw(d: DrawCtx, model: SimModel) {
    const m = model as BT;
    const { ctx, w, h } = d;
    const t = (ar: string, en: string) => (d.isAr ? ar : en);
    card(d, t('النبضات الصوتية', 'Beats'));
    // Show 0.25 s of the sum, with the envelope drawn dashed.
    const win = 0.25;
    const pl = plot(ctx, [70, 64, w - 34, h - 86], [m.t, m.t + win], [-2, 2], t('الزمن (ث)', 'Time (s)'), t('الضغط', 'Pressure'));
    const a: number[][] = [];
    const s: number[][] = [];
    const e1: number[][] = [];
    const e2: number[][] = [];
    const N = 500;
    const Ad = 0.9;
    const dfHalf = Math.abs(m.f1 - m.f2) / 2;
    for (let i = 0; i <= N; i++) {
      const tt = m.t + (i / N) * win;
      const y1 = Math.sin(2 * Math.PI * m.f1 * tt);
      const y2 = Math.sin(2 * Math.PI * m.f2 * tt);
      const env = 2 * Math.abs(Math.cos(2 * Math.PI * dfHalf * tt)) * Ad;
      a.push([pl.X(tt), pl.Y(y1 * 0.6 + 0.8)]);
      s.push([pl.X(tt), pl.Y((y1 + y2) * Ad)]);
      e1.push([pl.X(tt), pl.Y(env)]);
      e2.push([pl.X(tt), pl.Y(-env)]);
    }
    seg(ctx, s, K.violet, 2.5);
    seg(ctx, e1, K.amber, 2, [6, 4]);
    seg(ctx, e2, K.amber, 2, [6, 4]);
    label(ctx, t('المجموع', 'Sum'), w - 50, pl.Y(1.6), { size: 12, color: K.violet, align: 'right', weight: 700 });
    label(ctx, t('المغلف المتقطع', 'Dashed envelope'), w - 50, pl.Y(-1.6), { size: 12, color: K.amber, align: 'right', weight: 700 });
    label(ctx, t(`تردد النبضات ${fmt(Math.abs(m.f1 - m.f2), 1)} هرتز`, `Beat rate ${fmt(Math.abs(m.f1 - m.f2), 1)} Hz`), w / 2, h - 30, { size: 13, color: K.sub, align: 'center' });
  },
} satisfies SimModule;
