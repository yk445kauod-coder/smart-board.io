import type { Bar, DrawCtx, Params, SimModel, SimModule } from '../../types';
import { card, clamp, K, label, plot, ro, seg } from './kit';
import { flag, num } from '../util';

interface FR extends SimModel {
  t: number;
  terms: number;
  square: boolean;
  amps: number[];
}

// Amplitude of harmonic k (k = 1, 2, 3 ...) of the target wave.
function harmonicAmp(k: number, square: boolean): number {
  if (square) return k % 2 === 1 ? 4 / (Math.PI * k) : 0;
  return (2 / (Math.PI * k)) * (k % 2 === 1 ? 1 : -1);
}

function create(p: Params): SimModel {
  const terms = Math.round(clamp(num(p, 'terms', 5), 1, 15));
  const square = flag(p, 'square', true);
  const amps: number[] = [];
  for (let k = 1; k <= terms; k++) amps.push(Math.abs(harmonicAmp(k, square)));
  const m: FR = {
    t: 0,
    terms,
    square,
    amps,
    step(dt: number) {
      m.t += dt;
    },
    readouts() {
      const last = amps[terms - 1] ?? 0;
      return [
        ro('terms', 'عدد التوافقيات المستخدمة', 'Harmonics used', terms, '', 0),
        ro('a1', 'سعة الأساسية', 'Fundamental amplitude', harmonicAmp(1, square), '', 3),
        ro('last', 'سعة آخر توافقية', 'Last harmonic amplitude', last, '', 3),
        ro('sum', 'مجموع السعات', 'Sum of amplitudes', amps.reduce((a, b) => a + b, 0), '', 2),
      ];
    },
    bars(): Bar[] {
      const max = 4 / Math.PI;
      return amps.map((a, i) => ({
        key: `h${i + 1}`,
        label: { ar: `ح${i + 1}`, en: `H${i + 1}` },
        value: a,
        max,
        color: i % 2 === 0 ? K.blue : K.amber,
      }));
    },
  };
  return m;
}

export default {
  animated: true,
  create,
  draw(d: DrawCtx, model: SimModel) {
    const m = model as FR;
    const { ctx, w, h } = d;
    const t = (ar: string, en: string) => (d.isAr ? ar : en);
    card(d, t('جمع التوافقيات (فورييه)', 'Adding harmonics (Fourier)'));
    // The picture scrolls slowly so the wave looks alive; one period spans x = 0..2π.
    const shift = m.t * 0.8;
    const pl = plot(ctx, [70, 64, w - 34, h - 86], [0, 2 * Math.PI], [-1.6, 1.6], t('الطور (راديان)', 'Phase (radians)'), t('الإشارة', 'Signal'));
    const pts: number[][] = [];
    const base: number[][] = [];
    const N = 400;
    for (let i = 0; i <= N; i++) {
      const x = (i / N) * 2 * Math.PI;
      let y = 0;
      for (let k = 1; k <= m.terms; k++) y += harmonicAmp(k, m.square) * Math.sin(k * (x - shift));
      pts.push([pl.X(x), pl.Y(y)]);
      base.push([pl.X(x), pl.Y((4 / Math.PI) * Math.sin(x - shift))]);
    }
    seg(ctx, base, K.faint, 1.5, [5, 5]);
    seg(ctx, pts, K.blue, 3);
    label(ctx, t(`${m.square ? 'موجة مربعة' : 'موجة منشارية'} بـ ${m.terms} توافقيات`, `${m.square ? 'Square' : 'Sawtooth'} wave with ${m.terms} harmonics`), w / 2, h - 30, { size: 13, color: K.sub, align: 'center' });
    label(ctx, t('المنقّط: الأساسية فقط', 'Dotted: fundamental only'), w - 40, pl.Y(1.45), { size: 11, color: K.faint, align: 'right' });
  },
} satisfies SimModule;
