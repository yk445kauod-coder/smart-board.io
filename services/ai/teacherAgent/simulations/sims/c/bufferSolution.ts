import type { DrawCtx, Params, SimModel, SimModule } from '../../types';
import { card, clamp, K, label, ro, pick, plot, seg, dot, jar } from './kit';
import { num } from '../util';

const PKA = 4.76;
const V_ML = 100;

function read(p: Params) {
  return {
    acid: clamp(num(p, 'acid', 50), 10, 100),
    salt: clamp(num(p, 'salt', 50), 10, 100),
    add: clamp(num(p, 'add', 0), 0, 20),
  };
}

/** Henderson-Hasselbalch pH after adding strong acid (mmol). */
function bufferPH(acid: number, salt: number, add: number): number {
  if (add >= salt) return -Math.log10(Math.max(1e-9, (add - salt) / V_ML));
  return PKA + Math.log10((salt - add) / (acid + add));
}

function waterPH(add: number): number {
  if (add <= 0) return 7;
  return Math.min(7, -Math.log10(add / V_ML));
}

function phColor(pH: number): string {
  const x = clamp(pH, 0, 14);
  const mix = (a: number[], b: number[], f: number) => a.map((v, i) => Math.round(v + ((b[i] ?? 0) - v) * f));
  const c = x < 7 ? mix([220, 38, 38], [34, 197, 94], x / 7) : mix([34, 197, 94], [37, 99, 235], (x - 7) / 7);
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

function create(p: Params): SimModel {
  const v = read(p);
  return {
    step() {
      /* static */
    },
    readouts() {
      return [
        ro('pH', 'pH المحلول المنظم', 'Buffer pH', bufferPH(v.acid, v.salt, v.add), '', 2),
        ro('pHw', 'pH الماء بنفس الإضافة', 'pH of water with the same addition', waterPH(v.add), '', 2),
        ro('ratio', 'نسبة الخلات إلى الحمض', 'Acetate to acid ratio', v.salt / (v.acid + v.add), '', 2),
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
    card(d, t('المحلول المنظم (حمض الخليك + خلات الصوديوم)', 'Buffer (acetic acid + sodium acetate)'));
    const pH = bufferPH(v.acid, v.salt, v.add);
    const pw = waterPH(v.add);
    const bw = Math.min(100, w * 0.18);
    const bh = h * 0.5;
    const by = 80;
    const x1 = w * 0.1;
    const x2 = x1 + bw + 36;
    jar(ctx, x1, by, bw, bh, 0.9, phColor(pH));
    jar(ctx, x2, by, bw, bh, 0.9, phColor(pw));
    label(ctx, t(`منظم pH ${pH.toFixed(2)}`, `Buffer pH ${pH.toFixed(2)}`), x1 + bw / 2, by + bh + 18, { size: 12, weight: 700, align: 'center' });
    label(ctx, t(`ماء pH ${pw.toFixed(2)}`, `Water pH ${pw.toFixed(2)}`), x2 + bw / 2, by + bh + 18, { size: 12, weight: 700, align: 'center' });
    label(ctx, t(`إضافة حمض: ${v.add.toFixed(1)} mmol`, `Acid added: ${v.add.toFixed(1)} mmol`), w / 2, h - 34, { size: 12, color: K.sub, align: 'center' });
    const pl = plot(ctx, [w * 0.6, 70, w - 26, h - 80], [0, 100], [2, 8], t('الخلات (mmol)', 'Acetate (mmol)'), t('pH', 'pH'));
    const pts: number[][] = [];
    for (let s = 1; s <= 100; s += 2) pts.push([pl.X(s), pl.Y(clamp(PKA + Math.log10(s / v.acid), 2, 8))]);
    seg(ctx, pts, K.teal, 2.5);
    seg(ctx, [[pl.x0, pl.Y(PKA)], [pl.x1, pl.Y(PKA)]], K.faint, 1, [4, 4]);
    label(ctx, `pKa = ${PKA}`, pl.x0 + 6, pl.Y(PKA) - 10, { size: 10, color: K.sub });
    dot(ctx, pl.X(v.salt), pl.Y(clamp(pH, 2, 8)), 6, K.red, '#ffffff');
  },
} satisfies SimModule;
