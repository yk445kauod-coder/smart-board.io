import type { DrawCtx, Params, SimModel, SimModule } from '../../types';
import { card, cardLayout, clamp, K, ro, pick, rr, meter } from './kit';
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
  return {
    step() {
      /* static: nothing moves */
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
}

function gasNote(gas: boolean, ar: boolean): string {
  if (ar) return gas ? 'غاز: 1 مول = 22.4 لتر عند الظروف القياسية' : 'المواد الصلبة والسائلة: استخدم الكتلة والمولات فقط';
  return gas ? 'Gas: 1 mol = 22.4 L at STP' : 'Solids and liquids: use mass and moles only';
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
    const L = cardLayout(d);
    const steps = [
      { ar: 'جرام', en: 'grams', val: `${v.grams.toFixed(1)} g`, col: K.blue },
      { ar: 'مول', en: 'moles', val: `${c.moles.toFixed(3)} mol`, col: K.violet },
      { ar: 'جزيئات', en: 'particles', val: `${(c.particles / 1e23).toFixed(2)} × 10²³`, col: K.teal },
    ];
    const bw = (w - 100) / 3;
    const boxW = bw - 24;
    steps.forEach((st, i) => {
      const x = 40 + i * bw;
      rr(ctx, x, 70, boxW, 78, 12);
      ctx.fillStyle = st.col;
      ctx.fill();
      L.reserve({ x0: x, y0: 70, x1: x + boxW, y1: 148 });
      L.text(d.isAr ? st.ar : st.en, x + boxW / 2, 92, { fixed: true, align: 'center', size: 13, color: '#ffffff', weight: 600, maxW: boxW - 10 });
      L.text(st.val, x + boxW / 2, 120, { fixed: true, align: 'center', size: 14, color: '#ffffff', weight: 700, maxW: boxW - 10 });
      if (i < 2) L.text('→', x + bw - 12, 108, { fixed: true, size: 20, color: K.sub, align: 'center' });
    });
    L.text(d.isAr ? s?.ar ?? '' : s?.en ?? '', w / 2, 170, { size: 14, weight: 700, align: 'center', maxW: w - 32 });
    L.text(t(`الكتلة المولية ${c.M.toFixed(2)} g/mol  ·  1 مول = 6.022 × 10²³`, `Molar mass ${c.M.toFixed(2)} g/mol  ·  1 mol = 6.022 × 10²³`), w / 2, 190, { size: 12, color: K.sub, align: 'center', maxW: w - 32 });
    // Mole pile: one dot per quarter mole, 20 per row, at most 3 rows, bottom-up from a fixed baseline.
    const dots = Math.min(60, Math.round(c.moles * 4));
    const cols = 20;
    const base = h - 62;
    for (let i = 0; i < dots; i++) {
      const x = 40 + (i % cols) * 12;
      const y = base - Math.floor(i / cols) * 10;
      ctx.beginPath();
      ctx.arc(x, y, 4, 0, Math.PI * 2);
      ctx.fillStyle = K.violet;
      ctx.fill();
    }
    L.reserve({ x0: 36, y0: base - 30, x1: 36 + cols * 12, y1: base + 6 });
    L.text(t('كل نقطة = ربع مول (تقريبا)', 'Each dot = about a quarter mole'), 40, h - 28, { size: 11, color: K.sub, maxW: w * 0.5 - 20 });
    meter(ctx, w * 0.56, h - 46, w * 0.36, 10, Math.min(1, c.moles / 5), K.violet);
    L.reserve({ x0: w * 0.56, y0: h - 48, x1: w * 0.92, y1: h - 34 });
    L.text(t(gasNote(s?.gas ?? false, true), gasNote(s?.gas ?? false, false)), w * 0.56, h - 26, { size: 10, color: K.sub, maxW: w * 0.36 });
  },
} satisfies SimModule;
