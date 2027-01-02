import type { DrawCtx, Params, SimModel, SimModule } from '../../types';
import { card, cardLayout, clamp, K, ro, pick, rr, meter } from './kit';
import { num } from '../util';

/** Sandwich recipe: 2 bread + 1 cheese + 1 ham. The smallest count limits the sandwiches. */
const RECIPE = [
  { ar: 'خبز', en: 'Bread', per: 2, color: '#d6a15b' },
  { ar: 'جبنة', en: 'Cheese', per: 1, color: K.amber },
  { ar: 'لحمة', en: 'Ham', per: 1, color: K.pink },
];

function read(p: Params) {
  return {
    bread: Math.round(clamp(num(p, 'bread', 10), 0, 30)),
    cheese: Math.round(clamp(num(p, 'cheese', 6), 0, 30)),
    ham: Math.round(clamp(num(p, 'ham', 8), 0, 30)),
  };
}

function calc(v: { bread: number; cheese: number; ham: number }) {
  const have = [v.bread, v.cheese, v.ham];
  const made = RECIPE.map((r, i) => Math.floor((have[i] ?? 0) / r.per));
  const max = Math.min(...made);
  const limit = made.indexOf(max);
  const used = RECIPE.map((r) => max * r.per);
  const left = have.map((hv, i) => hv - (used[i] ?? 0));
  return { max, limit, left, used, have };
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
        ro('max', 'أكبر عدد من السندويتشات', 'Most sandwiches possible', c.max, '', 0),
        ro('bread', 'الخبز المتبقي', 'Bread left over', c.left[0] ?? 0, '', 0),
        ro('cheese', 'الجبنة المتبقية', 'Cheese left over', c.left[1] ?? 0, '', 0),
        ro('ham', 'اللحمة المتبقية', 'Ham left over', c.left[2] ?? 0, '', 0),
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
    card(d, t('المادة المحددة (الساندويتش)', 'Limiting reagent (sandwiches)'));
    const L = cardLayout(d);
    // Sandwich icons on the left: one per sandwich made (12 shown at most).
    const sx = w * 0.3;
    const sy = h * 0.55;
    const shown = Math.min(c.max, 12);
    const rows = Math.ceil(shown / 4);
    for (let i = 0; i < shown; i++) {
      const x = sx - 50 + (i % 4) * 26;
      const y = sy - 30 - Math.floor(i / 4) * 22;
      rr(ctx, x, y, 44, 16, 6);
      ctx.fillStyle = '#d6a15b';
      ctx.fill();
      ctx.fillStyle = K.pink;
      ctx.fillRect(x + 4, y + 6, 36, 4);
    }
    if (shown > 0) L.reserve({ x0: sx - 50, y0: sy - 30 - (rows - 1) * 22, x1: sx - 6 + 70, y1: sy - 14 });
    L.text(t(`السندويتشات: ${c.max}`, `Sandwiches: ${c.max}`), sx, sy + 24, { align: 'center', size: 14, weight: 700, maxW: w * 0.46 });
    // Ingredient bars: what is in stock (grey track) and what the sandwiches use (colour).
    const bx = w * 0.56;
    const bw = w - bx - 28;
    const maxHave = Math.max(1, ...c.have);
    RECIPE.forEach((r, i) => {
      const y = 92 + i * 50;
      L.text(d.isAr ? r.ar : r.en, bx, y, { size: 13, weight: 700, maxW: bw });
      meter(ctx, bx, y + 14, bw, 14, (c.have[i] ?? 0) / maxHave, K.grid);
      meter(ctx, bx, y + 14, bw, 14, (c.used[i] ?? 0) / maxHave, r.color);
      L.reserve({ x0: bx, y0: y + 6, x1: bx + bw, y1: y + 22 });
      L.text(`${c.have[i] ?? 0} / ${c.used[i] ?? 0}`, bx, y + 38, { size: 11, color: K.sub, maxW: bw });
    });
    const lim = RECIPE[c.limit];
    L.text(t(`المادة المحددة: ${lim?.ar ?? ''}`, `Limiting: ${lim?.en ?? ''}`), w / 2, h - 52, { align: 'center', size: 14, weight: 700, color: K.violet, maxW: w - 32 });
    L.text(t('الوصفة: ٢ خبز + ١ جبنة + ١ لحمة لكل سندويتش', 'Recipe: 2 bread + 1 cheese + 1 ham per sandwich'), w / 2, h - 26, { align: 'center', size: 11, color: K.sub, maxW: w - 32 });
  },
} satisfies SimModule;
