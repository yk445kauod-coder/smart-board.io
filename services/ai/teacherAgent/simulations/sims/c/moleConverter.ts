import type { DrawCtx, Params, SimModel, SimModule } from '../../types';
import { card, clamp, K, label, ro, pick, rr, meter } from './kit';
import { num } from '../util';

const AVOGADRO = 6.022e23;
const SUBS = [
  { ar: 'الماء H₂O', en: 'Water H₂O', M: 18.02, gas: false },
  { ar: 'ملح الطعام NaCl', en: 'Table salt NaCl', M: 58.44, gas: false },
  { ar: 'ثاني أكسيد الكربون CO₂', en: 'Carbon dioxide CO₂', M: 44.01, gas: true },
  { ar: 'الجلوكوز C₆H₁₂O₆', en: 'Glucose C₆H₁₂O₆', M: 180.16, gas: false },
];

function read(p: Params) {
  return {
    sub: Math.round(clamp(num(p, 'substance', 0), 0, SUBS.length - 1)),
    grams: clamp(num(p, 'grams', 36), 0, 500),
  };
}

function conv(v: { sub: number; grams: number }) {
  const s = SUBS[v.sub] ?? SUBS[0];
  const M = s?.M ?? 18.02;
  const moles = v.grams / M;
  return { M, moles, particles: moles * AVOGADRO, litres: moles * 22.414 };
}

function create(p: Params): SimModel {
  const v = read(p);
  const c = conv(v);
  const m: SimModel = {
    step() {
      /* static */
    },
    readouts() {
      return [
        ro('M', 'الكتلة المولية', 'Molar mass', c.M, 'g/mol', 2),
        ro('mol', 'عدد المولات', 'Moles', c.moles, 'mol', 3),
        ro('part', 'عدد الجزيئات أو الوحدات', 'Particles or formula units', c.particles / 1e23, '×10²³', 2),
        ro('vol', 'الحجم للغاز عند الظروف القياسية', 'Gas volume at STP (gas only)', c.litres, 'L', 2),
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
    const t = pick(d);
    const v = read(params);
    const s = SUBS[v.sub] ?? SUBS[0];
    const c = conv(v);
    card(d, t('المول وعدد أفوجادرو', 'The mole and Avogadro number'));
    const steps = [
      { ar: 'جرام', en: 'grams', val: `${v.grams.toFixed(1)} g`, col: K.blue },
      { ar: 'مول', en: 'moles', val: `${c.moles.toFixed(3)} mol`, col: K.violet },
      { ar: 'جزيئات', en: 'particles', val: `${(c.particles / 1e23).toFixed(2)} × 10²³`, col: K.teal },
    ];
    const bw = (w - 100) / 3;
    steps.forEach((st, i) => {
      const x = 40 + i * bw;
      rr(ctx, x, 70, bw - 24, 78, 12);
      ctx.fillStyle = st.col;
      ctx.fill();
      label(ctx, d.isAr ? st.ar : st.en, x + (bw - 24) / 2, 92, { size: 13, color: '#ffffff', align: 'center', weight: 600 });
      label(ctx, st.val, x + (bw - 24) / 2, 120, { size: 14, color: '#ffffff', align: 'center', weight: 700 });
      if (i < 2) label(ctx, '→', x + bw - 12, 108, { size: 20, color: K.sub, align: 'center' });
    });
    label(ctx, d.isAr ? s?.ar ?? '' : s?.en ?? '', w / 2, 178, { size: 14, weight: 700, align: 'center' });
    label(ctx, t(`الكتلة المولية ${c.M.toFixed(2)} g/mol  ·  1 مول = 6.022 × 10²³`, `Molar mass ${c.M.toFixed(2)} g/mol  ·  1 mol = 6.022 × 10²³`), w / 2, 200, { size: 12, color: K.sub, align: 'center' });
    // Mole pile: one dot per 0.25 mol up to 40 dots, scaled to fit.
    const dots = Math.min(200, Math.round(c.moles * 4));
    const cols = 20;
    for (let i = 0; i < dots; i++) {
      const x = 60 + (i % cols) * 18;
      const y = h - 110 - Math.floor(i / cols) * 16;
      ctx.beginPath();
      ctx.arc(x, y, 5, 0, Math.PI * 2);
      ctx.fillStyle = K.violet;
      ctx.fill();
    }
    label(ctx, t('كل نقطة = ربع مول (تقريبا)', 'Each dot = about a quarter mole'), 60, h - 30, { size: 11, color: K.sub });
    meter(ctx, w * 0.55, h - 60, w * 0.35, 12, Math.min(1, c.moles / 5), K.violet);
    label(ctx, t(gasNote(s?.gas ?? false, d.isAr), gasNote(s?.gas ?? false, false)), w * 0.55, h - 36, { size: 10, color: K.sub });
  },
} satisfies SimModule;

function gasNote(gas: boolean, ar: boolean): string {
  if (ar) return gas ? 'غاز: 1 مول = 22.4 لتر عند الظروف القياسية' : 'المواد الصلبة والسائلة: استخدم الكتلة والمولات فقط';
  return gas ? 'Gas: 1 mol = 22.4 L at STP' : 'Solids and liquids: use mass and moles only';
}
