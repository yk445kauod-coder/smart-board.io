import type { DrawCtx, Params, SimModel, SimModule } from '../../types';
import { card, clamp, K, label, ro, pick, meter } from './kit';
import { num } from '../util';

/** Indicators: colour below the low pH, colour above the high pH, and the mix in between. */
const IND = [
  { ar: 'الفينول فثالين', en: 'Phenolphthalein', lo: 8.2, hi: 10, c0: [255, 255, 255], c1: [219, 39, 119] },
  { ar: 'الميثيل البرتقالي', en: 'Methyl orange', lo: 3.1, hi: 4.4, c0: [220, 38, 38], c1: [250, 204, 21] },
  { ar: 'أزرق البروموثيمول', en: 'Bromothymol blue', lo: 6.0, hi: 7.6, c0: [250, 204, 21], c1: [37, 99, 235] },
];

const ACID_ML = 25;
const CONC = 0.1;

function pHAt(addMl: number): number {
  const nA = (ACID_ML / 1000) * CONC;
  const nB = (addMl / 1000) * CONC;
  const V = (ACID_ML + addMl) / 1000;
  if (nB < nA - 1e-12) return -Math.log10((nA - nB) / V);
  if (Math.abs(nB - nA) < 1e-12) return 7;
  return 14 + Math.log10((nB - nA) / V);
}

function read(p: Params) {
  return {
    ind: Math.round(clamp(num(p, 'indicator', 0), 0, IND.length - 1)),
    add: clamp(num(p, 'added', 0), 0, 50),
  };
}

function colourAt(ind: number, pH: number): string {
  const I = IND[ind] ?? IND[0];
  if (!I) return K.ink;
  const f = clamp((pH - I.lo) / (I.hi - I.lo), 0, 1);
  const c = I.c0.map((a, i) => Math.round(a + ((I.c1[i] ?? 0) - a) * f));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

function create(p: Params): SimModel {
  const v = read(p);
  const m: SimModel = {
    step() {
      /* static */
    },
    readouts() {
      return [
        ro('pH', 'pH في الدورق', 'pH in the flask', pHAt(v.add), '', 2),
        ro('add', 'الصودا المضافة', 'Base added', v.add, 'mL', 1),
        ro('eq', 'نقطة التكافؤ عند', 'Equivalence point at', ACID_ML, 'mL', 0),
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
    card(d, t('معايرة حمض بقاعدة مع الكاشف', 'Acid-base titration with indicator'));
    const pH = pHAt(v.add);
    const cx = w * 0.5;
    // Burette with the base level going down as it is added.
    const bx = cx - 18;
    ctx.fillStyle = K.grid;
    ctx.fillRect(bx, 70, 36, 170);
    ctx.fillStyle = 'rgba(147,197,253,0.6)';
    ctx.fillRect(bx + 3, 70 + (v.add / 50) * 166, 30, 170 - (v.add / 50) * 166 - 2);
    ctx.strokeStyle = K.sub;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(bx, 70, 36, 170);
    label(ctx, `${v.add.toFixed(1)} mL`, cx, 52, { size: 12, align: 'center', color: K.sub });
    // Flask with the indicator colour.
    const fx = cx - 90;
    const fy = 250;
    ctx.beginPath();
    ctx.moveTo(cx - 12, 240);
    ctx.lineTo(cx - 12, 262);
    ctx.lineTo(fx - 12, h - 70);
    ctx.lineTo(fx + 180 + 12, h - 70);
    ctx.lineTo(cx + 12, 262);
    ctx.lineTo(cx + 12, 240);
    ctx.fillStyle = 'rgba(241,245,249,0.9)';
    ctx.fill();
    ctx.save();
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = colourAt(v.ind, pH);
    ctx.fillRect(fx, fy + 30, 180, h - 70 - fy - 30 - 2);
    ctx.restore();
    ctx.strokeStyle = K.sub;
    ctx.lineWidth = 2;
    ctx.stroke();
    label(ctx, t(`pH = ${pH.toFixed(2)}`, `pH = ${pH.toFixed(2)}`), cx, h - 52, { size: 14, weight: 700, align: 'center' });
    meter(ctx, w * 0.2, h - 30, w * 0.6, 8, pH / 14, pH < 7 ? K.red : K.blue);
    label(ctx, t('حمض قوي (HCl) 25 mL + صودا قوية (NaOH) 0.1 M', 'Strong acid (HCl) 25 mL + strong base (NaOH) 0.1 M'), w / 2, 100, { size: 10, color: K.sub, align: 'center' });
    label(ctx, d.isAr ? IND[v.ind]?.ar ?? '' : IND[v.ind]?.en ?? '', w * 0.85, 120, { size: 12, weight: 700, align: 'center' });
  },
} satisfies SimModule;
