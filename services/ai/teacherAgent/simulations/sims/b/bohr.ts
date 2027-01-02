import type { DrawCtx, Params, SimModel, SimModule } from '../../types';
import { card, clamp, K, dot, fmt, label, ro, seg } from './kit';
import { num } from '../util';

// Energy level E_n = −13.6 / n² eV. Photon wavelength λ = 1240 / ΔE nm.
function levelE(n: number) {
  return -13.6 / (n * n);
}

function create(p: Params): SimModel {
  const from = Math.round(clamp(num(p, 'from', 3), 1, 6));
  const to = Math.round(clamp(num(p, 'to', 2), 1, 6));
  const dE = levelE(from) - levelE(to);
  const wl = dE === 0 ? Infinity : 1240 / Math.abs(dE);
  const m: SimModel = {
    step() {
      // Static diagram.
    },
    readouts() {
      return [
        ro('dE', 'فرق الطاقة بين المستويين', 'Energy gap between levels', Math.abs(dE), 'eV', 2),
        ro('lambda', 'طول موجة الفوتون', 'Photon wavelength', Number.isFinite(wl) ? wl : 0, 'nm', 1),
        ro('E', 'طاقة المستوى الأعلى', 'Energy of higher level', levelE(Math.max(from, to)), 'eV', 2),
        ro('series', 'سلسلة الخط (1=ليمان، 2=بالمر، 3=باشن)', 'Series (1=Lyman, 2=Balmer, 3=Paschen)', to === 1 ? 1 : to === 2 ? 2 : to === 3 ? 3 : 0, '', 0),
      ];
    },
  };
  return m;
}

export default {
  animated: false,
  create,
  draw(d: DrawCtx, _model: SimModel, params: Params) {
    const { ctx, w, h } = d;
    const t = (ar: string, en: string) => (d.isAr ? ar : en);
    card(d, t('ذرة الهيدروجين (نموذج بور)', 'Hydrogen atom (Bohr model)'));
    const from = Math.round(clamp(num(params, 'from', 3), 1, 6));
    const to = Math.round(clamp(num(params, 'to', 2), 1, 6));
    const top = 70;
    const bot = h - 60;
    const lx = w * 0.18;
    const rx = w * 0.62;
    const Y = (e: number) => bot - ((e + 13.6) / 13.6) * (bot - top);
    // Energy ladder for n = 1..6.
    for (let n = 1; n <= 6; n++) {
      const y = Y(levelE(n));
      seg(ctx, [[lx, y], [rx, y]], n === from || n === to ? K.blue : K.faint, n === from || n === to ? 3 : 1.5);
      label(ctx, `n=${n}`, lx - 8, y + 4, { size: 12, color: K.sub, align: 'right' });
      if (n <= 4) label(ctx, `${fmt(levelE(n), 2)} eV`, rx + 8, y + 4, { size: 11, color: K.sub, align: 'left' });
    }
    // Transition arrow.
    if (from !== to) {
      const y1 = Y(levelE(from));
      const y2 = Y(levelE(to));
      const ax = (lx + rx) / 2 + (from > to ? -20 : 20);
      seg(ctx, [[ax, y1], [ax, y2]], K.red, 2.5);
      dot(ctx, ax, y2, 4, K.red);
    }
    // Photon spectrum on the bottom-right: emission line at wavelength.
    const sy = h - 34;
    const sx0 = w * 0.08;
    const sx1 = w * 0.92;
    const visX = (nm: number) => sx0 + ((nm - 380) / (780 - 380)) * (sx1 - sx0);
    const dE = Math.abs(levelE(from) - levelE(to));
    const wl = dE === 0 ? 0 : 1240 / dE;
    seg(ctx, [[sx0, sy], [sx1, sy]], K.grid, 10);
    if (wl >= 380 && wl <= 780) {
      seg(ctx, [[visX(wl), sy - 12], [visX(wl), sy + 12]], K.ink, 4);
    }
    label(ctx, t('الأشعة فوق البنفسجية', 'UV'), sx0, sy - 14, { size: 10, color: K.sub, align: 'left' });
    label(ctx, t('الأشعة تحت الحمراء', 'IR'), sx1, sy - 14, { size: 10, color: K.sub, align: 'right' });
    label(ctx, dE === 0 ? t('لا يوجد انتقال', 'No transition') : t(`λ = ${fmt(wl, 0)} نانومتر`, `λ = ${fmt(wl, 0)} nm`), w / 2, h - 2, { size: 11, color: K.ink, align: 'center', weight: 700 });
    label(ctx, t('المستوى الأعلى يعني طاقة أكبر (أقرب للصفر)', 'Higher level means more energy (closer to zero)'), lx, 50, { size: 11, color: K.sub, align: 'left' });
  },
} satisfies SimModule;
