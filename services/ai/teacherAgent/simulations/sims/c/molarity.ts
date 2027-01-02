import type { DrawCtx, Params, SimModel, SimModule } from '../../types';
import { card, cardLayout, clamp, K, ro, pick, beaker, meter } from './kit';
import { num } from '../util';

const M_NACL = 58.44;
/** Glass capacity in litres: a full glass is 1.6 L, the liquid rises to its own volume. */
const CAP = 1.6;

function read(p: Params) {
  return {
    grams: clamp(num(p, 'grams', 11.7), 0, 60),
    vol: clamp(num(p, 'volume', 0.5), 0.1, 1),
    water: clamp(num(p, 'water', 0), 0, 1),
  };
}

function calc(v: { grams: number; vol: number; water: number }) {
  const mol = v.grams / M_NACL;
  const c1 = mol / v.vol;
  const vFinal = v.vol + v.water;
  const c2 = mol / vFinal;
  return { mol, c1, c2, vFinal };
}

function create(p: Params): SimModel {
  const v = read(p);
  const c = calc(v);
  return {
    step() {
      /* static: nothing moves */
    },
    readouts() {
      return [
        ro('mol', 'عدد مولات الملح', 'Moles of salt', c.mol, 'mol', 3),
        ro('c1', 'التركيز قبل التخفيف', 'Concentration before dilution', c.c1, 'mol/L', 3),
        ro('c2', 'التركيز بعد التخفيف', 'Concentration after dilution', c.c2, 'mol/L', 3),
        ro('vf', 'الحجم بعد إضافة الماء', 'Volume after adding water', c.vFinal, 'L', 2),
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
    const c = calc(v);
    card(d, t('التركيز المولاري والتخفيف', 'Molarity and dilution'));
    const L = cardLayout(d);
    L.text(t(`الملح ${v.grams.toFixed(1)} g = ${c.mol.toFixed(3)} mol  ·  M = مول / لتر`, `Salt ${v.grams.toFixed(1)} g = ${c.mol.toFixed(3)} mol  ·  M = mol / L`), w / 2, 54, { align: 'center', size: 12, color: K.sub, maxW: w - 32 });
    const bw = Math.min(130, w * 0.27);
    const bh = h * 0.42;
    const by = 92;
    const bottom = by + bh;
    const xs = [w * 0.22 - bw / 2, w * 0.62 - bw / 2];
    const levels = [clamp(v.vol / CAP, 0, 1), clamp(c.vFinal / CAP, 0, 1)];
    const conc = [c.c1, c.c2];
    const names = [t('قبل التخفيف', 'Before dilution'), t('بعد التخفيف', 'After dilution')];
    xs.forEach((x, i) => {
      const strength = Math.min(1, (conc[i] ?? 0) / 1.5);
      beaker(ctx, x, by, bw, bh, levels[i] ?? 0, `rgba(37,99,235,${(0.25 + 0.75 * strength).toFixed(2)})`);
      L.reserve({ x0: x - 2, y0: by - 2, x1: x + bw + 2, y1: bottom + 2 });
      L.text(names[i] ?? '', x + bw / 2, bottom + 16, { align: 'center', size: 13, weight: 700, maxW: bw + 40 });
      L.text(`${(conc[i] ?? 0).toFixed(2)} M`, x + bw / 2, bottom + 36, { align: 'center', size: 13, color: K.blue, maxW: bw + 40 });
    });
    if (v.water > 0) {
      const x2 = xs[1] ?? 0;
      L.text(`+ ${v.water.toFixed(2)} L ${t('ماء', 'water')}`, x2 + bw / 2, by - 12, { align: 'center', size: 12, color: K.teal, maxW: bw + 60 });
    }
    meter(ctx, w * 0.3, h - 22, w * 0.4, 8, Math.min(1, c.c2 / 1.5), K.blue);
    L.reserve({ x0: w * 0.3, y0: h - 24, x1: w * 0.7, y1: h - 12 });
  },
} satisfies SimModule;
