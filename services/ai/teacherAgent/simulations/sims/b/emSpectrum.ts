import type { Bar, DrawCtx, Params, SimModel, SimModule } from '../../types';
import { card, clamp, K, dot, fmt, label, ro, wavelengthRGB } from './kit';
import { num } from '../util';

const C = 299792458;
const H_EV = 4.1357e-15; // eV·s

const BANDS: { min: number; ar: string; en: string; col: string }[] = [
  { min: 1, ar: 'موجات الراديو', en: 'Radio', col: '#94a3b8' },
  { min: 1e-3, ar: 'الميكروويف', en: 'Microwave', col: '#a78bfa' },
  { min: 7e-7, ar: 'تحت الحمراء', en: 'Infrared', col: '#dc2626' },
  { min: 4e-7, ar: 'الضوء المرئي', en: 'Visible light', col: '#16a34a' },
  { min: 1e-8, ar: 'فوق البنفسجية', en: 'Ultraviolet', col: '#7c3aed' },
  { min: 1e-11, ar: 'الأشعة السينية', en: 'X-rays', col: '#0d9488' },
  { min: 0, ar: 'أشعة جاما', en: 'Gamma rays', col: '#db2777' },
];

function bandOf(lam: number) {
  // Bands are listed from the longest wavelength down; the first one the wavelength exceeds wins.
  for (const b of BANDS) if (lam > b.min) return b;
  return BANDS[BANDS.length - 1]!;
}

function create(p: Params): SimModel {
  const logF = clamp(num(p, 'logF', 14.7), 4, 24);
  const f = Math.pow(10, logF);
  const lam = C / f;
  const E = H_EV * f;
  return {
    step() {
      // Static chart.
    },
    readouts() {
      return [
        ro('f', 'التردد', 'Frequency', f, 'Hz', 2),
        ro('lambda', 'الطول الموجي', 'Wavelength', lam, 'm', 2),
        ro('E', 'طاقة الفوتون', 'Photon energy', E, 'eV', 3),
        ro('band', 'النطاق (1 = راديو ... 7 = جاما)', 'Band index (1 radio ... 7 gamma)', BANDS.indexOf(bandOf(lam)) + 1, '', 0),
      ];
    },
    bars(): Bar[] {
      return [{ key: 'E', label: { ar: 'الطاقة (لوغاريتمي)', en: 'Energy (log scale)' }, value: clamp(Math.log10(Math.max(E, 1e-20)) + 12, 0, 12), max: 12, color: K.violet }];
    },
  };
}

export default {
  animated: false,
  create,
  draw(d: DrawCtx, _model: SimModel, params: Params) {
    const logF = clamp(num(params, 'logF', 14.7), 4, 24);
    const f = Math.pow(10, logF);
    const lam = C / f;
    const { ctx, w, h } = d;
    const t = (ar: string, en: string) => (d.isAr ? ar : en);
    card(d, t('الطيف الكهرومغناطيسي', 'The electromagnetic spectrum'));
    const x0 = 50;
    const x1 = w - 50;
    const y0 = h * 0.38;
    const bh = h * 0.18;
    // Log-scale bands from radio (left) to gamma (right), by frequency.
    const fracOf = (lg: number) => (lg - 4) / 20;
    const bandsF = [8.48, 11.48, 14.63, 14.88, 16.48, 19.48];
    const names = BANDS.length;
    for (let i = 0; i < names; i++) {
      const lo = i === 0 ? 4 : bandsF[i - 1] ?? 4;
      const hi = i === names - 1 ? 24 : bandsF[i] ?? 24;
      const xa = x0 + fracOf(lo) * (x1 - x0);
      const xb = x0 + fracOf(hi) * (x1 - x0);
      const b = BANDS[i]!;
      ctx.fillStyle = b.col;
      ctx.globalAlpha = 0.85;
      ctx.fillRect(xa, y0, Math.max(1, xb - xa - 1), bh);
      ctx.globalAlpha = 1;
      if (xb - xa > 34) label(ctx, d.isAr ? b.ar : b.en, (xa + xb) / 2, y0 + bh + 18, { size: 10, color: K.sub, align: 'center' });
    }
    // Marker for the chosen frequency.
    const mx = x0 + fracOf(logF) * (x1 - x0);
    ctx.strokeStyle = K.ink;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(mx, y0 - 14);
    ctx.lineTo(mx, y0 + bh + 6);
    ctx.stroke();
    dot(ctx, mx, y0 - 14, 5, K.ink);
    label(ctx, t('مؤشرك هنا', 'You are here'), mx, y0 - 26, { size: 12, color: K.ink, align: 'center', weight: 700 });
    // Colour swatch when the marker is in the visible band.
    if (lam >= 380e-9 && lam <= 780e-9) {
      ctx.fillStyle = wavelengthRGB(lam * 1e9);
      ctx.fillRect(w / 2 - 40, h * 0.7, 80, 34);
      label(ctx, t('لون مرئي', 'Visible colour'), w / 2, h * 0.7 + 52, { size: 12, color: K.sub, align: 'center' });
    } else {
      label(ctx, t('هذا الضوء غير مرئي للعين', 'This light is invisible to the eye'), w / 2, h * 0.7 + 18, { size: 12, color: K.sub, align: 'center' });
    }
    label(ctx, `10^${fmt(logF, 1)} Hz  ·  λ = ${lam >= 1 ? fmt(lam, 2) + ' m' : fmt(lam * 1e9, 1) + ' nm'}`, w / 2, h - 22, { size: 12, color: K.sub, align: 'center' });
  },
} satisfies SimModule;
