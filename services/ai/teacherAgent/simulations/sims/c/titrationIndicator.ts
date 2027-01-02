import type { DrawCtx, Params, SimModel, SimModule } from '../../types';
import { card, cardLayout, clamp, K, ro, pick, meter } from './kit';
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
  return {
    step() {
      /* static: nothing moves */
    },
    readouts() {
      return [
        ro('pH', 'pH في الدورق', 'pH in the flask', pHAt(v.add), '', 2),
        ro('add', 'الصودا المضافة', 'Base added', v.add, 'mL', 1),
        ro('eq', 'نقطة التكافؤ عند', 'Equivalence point at', ACID_ML, 'mL', 0),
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
    card(d, t('معايرة حمض بقاعدة مع الكاشف', 'Acid-base titration with indicator'));
    const L = cardLayout(d);
    const pH = pHAt(v.add);
    const cx = w * 0.5;
    L.text(t('حمض قوي (HCl) 25 mL + صودا قوية (NaOH) 0.1 M', 'Strong acid (HCl) 25 mL + strong base (NaOH) 0.1 M'), w / 2, 50, { align: 'center', size: 10, color: K.sub, maxW: w - 32 });
    // Burette: the liquid level falls as base is added.
    const bTop = 66;
    const bH = 110;
    const bx = cx - 12;
    ctx.fillStyle = K.grid;
    ctx.fillRect(bx, bTop, 24, bH);
    const liq = bTop + (v.add / 50) * bH;
    ctx.fillStyle = 'rgba(147,197,253,0.6)';
    ctx.fillRect(bx + 3, liq, 18, bTop + bH - liq - 2);
    ctx.strokeStyle = K.sub;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(bx, bTop, 24, bH);
    L.reserve({ x0: bx - 2, y0: bTop - 2, x1: bx + 24, y1: bTop + bH + 6 });
    L.text(`${v.add.toFixed(1)} mL`, cx + 20, bTop + 30, { size: 12, color: K.sub, maxW: 90 });
    // Flask: narrow neck, cone body, indicator colour inside the body.
    const neckTop = bTop + bH + 8;
    const bodyTop = neckTop + 16;
    const bottom = neckTop + 62;
    const outline = (): void => {
      ctx.beginPath();
      ctx.moveTo(cx - 8, neckTop);
      ctx.lineTo(cx - 8, bodyTop);
      ctx.lineTo(cx - 58, bottom);
      ctx.lineTo(cx + 58, bottom);
      ctx.lineTo(cx + 8, bodyTop);
      ctx.lineTo(cx + 8, neckTop);
      ctx.closePath();
    };
    ctx.save();
    outline();
    ctx.fillStyle = 'rgba(241,245,249,0.9)';
    ctx.fill();
    ctx.clip();
    ctx.fillStyle = colourAt(v.ind, pH);
    ctx.fillRect(cx - 60, bottom - 26, 120, 30);
    ctx.restore();
    outline();
    ctx.strokeStyle = K.sub;
    ctx.lineWidth = 2;
    ctx.stroke();
    L.reserve({ x0: cx - 60, y0: neckTop - 2, x1: cx + 60, y1: bottom + 2 });
    L.text(`pH = ${pH.toFixed(2)}`, w / 2, bottom + 16, { align: 'center', size: 14, weight: 700 });
    const indName = d.isAr ? IND[v.ind]?.ar ?? '' : IND[v.ind]?.en ?? '';
    L.text(`${t('الكاشف', 'Indicator')}: ${indName}`, cx + 70, bodyTop + 10, { size: 12, weight: 700, maxW: w - (cx + 70) - 16 });
    const mY = h - 22;
    meter(ctx, w * 0.2, mY, w * 0.6, 8, pH / 14, pH < 7 ? K.red : K.blue);
    L.reserve({ x0: w * 0.2, y0: mY - 2, x1: w * 0.8, y1: mY + 10 });
  },
} satisfies SimModule;
