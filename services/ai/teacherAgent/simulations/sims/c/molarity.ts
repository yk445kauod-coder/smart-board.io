import type { DrawCtx, Params, SimModel, SimModule } from '../../types';
import { card, clamp, K, label, ro, pick, beaker, meter } from './kit';
import { num } from '../util';

const M_NACL = 58.44;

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
  const m: SimModel = {
    step() {
      /* static */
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
  return m;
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
    const bw = Math.min(150, w * 0.26);
    const bh = h * 0.5;
    const by = h * 0.3;
    const x1 = w * 0.2 - bw / 2;
    const x2 = w * 0.62 - bw / 2;
    const maxV = 1.6;
    const fill1 = Math.min(1, v.vol / maxV);
    const fill2 = Math.min(1, c.vFinal / maxV);
    // Colour strength follows the concentration (0 = clear, 1 = strong blue).
    const strength = Math.min(1, c.c1 / 1.5);
    const col1 = `rgba(37,99,235,${0.25 + 0.75 * strength})`;
    const strength2 = Math.min(1, c.c2 / 1.5);
    const col2 = `rgba(37,99,235,${0.25 + 0.75 * strength2})`;
    beaker(ctx, x1, by + bh * (1 - fill1), bw, bh * fill1, 1, col1);
    beaker(ctx, x2, by + bh * (1 - fill2), bw, bh * fill2, 1, col2);
    label(ctx, t('قبل', 'Before'), x1 + bw / 2, by + bh + 16, { size: 13, weight: 700, align: 'center' });
    label(ctx, t('بعد', 'After'), x2 + bw / 2, by + bh + 16, { size: 13, weight: 700, align: 'center' });
    label(ctx, `${c.c1.toFixed(2)} M`, x1 + bw / 2, by + bh + 36, { size: 13, color: K.blue, align: 'center' });
    label(ctx, `${c.c2.toFixed(2)} M`, x2 + bw / 2, by + bh + 36, { size: 13, color: K.blue, align: 'center' });
    if (v.water > 0) {
      label(ctx, `+ ${v.water.toFixed(2)} L ${t('ماء', 'water')}`, (x1 + x2 + bw) / 2, by - 12, { size: 12, color: K.teal, align: 'center' });
    }
    label(ctx, t(`الملح ${v.grams.toFixed(1)} g = ${c.mol.toFixed(3)} mol  ·  M = مول / لتر`, `Salt ${v.grams.toFixed(1)} g = ${c.mol.toFixed(3)} mol  ·  M = mol / L`), w / 2, h - 34, { size: 12, color: K.sub, align: 'center' });
    meter(ctx, w * 0.3, h - 18, w * 0.4, 8, Math.min(1, c.c2 / 1.5), K.blue);
  },
} satisfies SimModule;
