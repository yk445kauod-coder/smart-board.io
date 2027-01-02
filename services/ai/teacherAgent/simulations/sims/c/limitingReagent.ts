import type { DrawCtx, Params, SimModel, SimModule } from '../../types';
import { card, clamp, K, label, ro, pick, rr, meter } from './kit';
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
  const used = RECIPE.map((r, i) => max * r.per);
  const left = have.map((h, i) => h - (used[i] ?? 0));
  return { max, limit, left, used, have };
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
        ro('max', 'أكبر عدد من السندويتشات', 'Most sandwiches possible', c.max, '', 0),
        ro('bread', 'الخبز المتبقي', 'Bread left over', c.left[0] ?? 0, '', 0),
        ro('cheese', 'الجبنة المتبقية', 'Cheese left over', c.left[1] ?? 0, '', 0),
        ro('ham', 'اللحمة المتبقية', 'Ham left over', c.left[2] ?? 0, '', 0),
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
    card(d, t('المادة المحددة (الساندويتش)', 'Limiting reagent (sandwiches)'));
    // Sandwiches: stacked icons, one per sandwich made.
    const sx = w * 0.3;
    const sy = h * 0.58;
    const shown = Math.min(c.max, 12);
    for (let i = 0; i < shown; i++) {
      const x = sx - 50 + (i % 4) * 26;
      const y = sy - 30 - Math.floor(i / 4) * 22;
      rr(ctx, x, y, 44, 16, 6);
      ctx.fillStyle = '#d6a15b';
      ctx.fill();
      ctx.fillStyle = K.pink;
      ctx.fillRect(x + 4, y + 6, 36, 4);
    }
    label(ctx, t(`السندويتشات: ${c.max}`, `Sandwiches: ${c.max}`), sx, sy + 32, { size: 14, weight: 700, align: 'center' });
    // Ingredient bars: have vs used.
    const bx = w * 0.56;
    const maxHave = Math.max(1, ...c.have);
    RECIPE.forEach((r, i) => {
      const y = 96 + i * 58;
      label(ctx, d.isAr ? r.ar : r.en, bx, y, { size: 13, weight: 700, align: d.isAr ? 'right' : 'left' });
      const bw = w - bx - 40;
      meter(ctx, bx, y + 14, bw, 14, (c.have[i] ?? 0) / maxHave, K.grid);
      meter(ctx, bx, y + 14, bw, 14, (c.used[i] ?? 0) / maxHave, r.color);
      label(ctx, `${c.have[i] ?? 0} / ${c.used[i] ?? 0}`, bx, y + 38, { size: 11, color: K.sub });
    });
    const lim = RECIPE[c.limit];
    label(ctx, t(`المادة المحددة: ${lim?.ar ?? ''}`, `Limiting: ${lim?.en ?? ''}`), w / 2, h - 36, { size: 14, weight: 700, align: 'center', color: K.violet });
    label(ctx, t('الوصفة: ٢ خبز + ١ جبنة + ١ لحمة لكل سندويتش', 'Recipe: 2 bread + 1 cheese + 1 ham per sandwich'), w / 2, h - 16, { size: 11, color: K.sub, align: 'center' });
  },
} satisfies SimModule;
