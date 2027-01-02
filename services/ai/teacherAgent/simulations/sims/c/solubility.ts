import type { DrawCtx, Params, SimModel, SimModule } from '../../types';
import { card, clamp, K, label, ro, pick, beaker, plot, seg, dot } from './kit';
import { num, rng } from '../util';

/** Approximate solubility curves: grams of solute per 100 g of water at each temperature (C). */
const SALTS = [
  { ar: 'ملح الطعام NaCl', en: 'Table salt NaCl', pts: [[0, 35.7], [20, 35.9], [60, 37.1], [100, 39.2]], col: K.blue },
  { ar: 'نترات البوتاسيوم KNO₃', en: 'Potassium nitrate KNO₃', pts: [[0, 13.3], [20, 31.6], [60, 110], [100, 246]], col: K.amber },
  { ar: 'هيدروكسيد الكالسيوم Ca(OH)₂', en: 'Calcium hydroxide Ca(OH)₂', pts: [[0, 0.19], [20, 0.17], [60, 0.12], [100, 0.07]], col: K.violet },
];

function sol(idx: number, T: number): number {
  const s = SALTS[idx] ?? SALTS[0];
  const pts = s?.pts ?? [];
  if (pts.length === 0) return 0;
  const tt = clamp(T, 0, 100);
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    if (!a || !b) continue;
    if (tt >= a[0] && tt <= b[0]) return a[1] + ((b[1] - a[1]) * (tt - a[0])) / (b[0] - a[0]);
  }
  return pts[pts.length - 1]?.[1] ?? 0;
}

function read(p: Params) {
  return {
    salt: Math.round(clamp(num(p, 'salt', 1), 0, SALTS.length - 1)),
    temp: clamp(num(p, 'temp', 20), 0, 100),
    amount: clamp(num(p, 'amount', 40), 0, 150),
  };
}

function create(p: Params): SimModel {
  const v = read(p);
  const s = sol(v.salt, v.temp);
  const m: SimModel = {
    step() {
      /* static */
    },
    readouts() {
      const dissolved = Math.min(v.amount, s);
      return [
        ro('sol', 'الذوبانية عند هذه الحرارة', 'Solubility at this temperature', s, 'g/100 g', 1),
        ro('dis', 'المذاب فعلا', 'Amount dissolved', dissolved, 'g', 1),
        ro('solid', 'الجزء الذي لم يذب', 'Undissolved solid', Math.max(0, v.amount - s), 'g', 1),
        ro('sat', 'المحلول مشبع؟ (1 = نعم)', 'Saturated? (1 = yes)', v.amount >= s ? 1 : 0, '', 0),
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
    const sp = SALTS[v.salt] ?? SALTS[0];
    card(d, t('الذوبان والأملاح', 'Solubility of salts'));
    const s = sol(v.salt, v.temp);
    const bx = w * 0.08;
    const bw = w * 0.3;
    const by = 80;
    const bh = h * 0.6;
    beaker(ctx, bx, by, bw, bh, 0.8, 'rgba(147,197,253,0.6)');
    // Undissolved solid as grains at the bottom (shrinks as more dissolves).
    const rest = Math.max(0, v.amount - s);
    const gr = rng(5);
    const grains = Math.min(80, Math.round(rest * 1.5));
    for (let i = 0; i < grains; i++) {
      dot(ctx, bx + 12 + gr() * (bw - 24), by + bh - 8 - gr() * 30, 3.5, sp?.col ?? K.blue);
    }
    // Dissolved particles: dots floating in the solution.
    const dis = Math.min(v.amount, s);
    const n = Math.round(dis * 0.6);
    for (let i = 0; i < n; i++) {
      dot(ctx, bx + 12 + gr() * (bw - 24), by + 20 + gr() * (bh - 60), 3, sp?.col ?? K.blue);
    }
    label(ctx, d.isAr ? sp?.ar ?? '' : sp?.en ?? '', bx + bw / 2, h - 50, { size: 13, weight: 700, align: 'center' });
    // Solubility curve with the current point.
    const pl = plot(ctx, [w * 0.52, 76, w - 28, h - 80], [0, 100], [0, 120], t('الحرارة (°C)', 'Temperature (°C)'), t('g لكل 100 g ماء', 'g per 100 g water'));
    const pts: number[][] = [];
    for (let T = 0; T <= 100; T += 4) pts.push([pl.X(T), pl.Y(Math.min(120, sol(v.salt, T)))]);
    seg(ctx, pts, sp?.col ?? K.blue, 2.5);
    dot(ctx, pl.X(v.temp), pl.Y(Math.min(120, s)), 6, K.red, '#ffffff');
    seg(ctx, [[pl.X(0), pl.Y(Math.min(120, v.amount))], [pl.X(100), pl.Y(Math.min(120, v.amount))]], K.faint, 1, [4, 4]);
    label(ctx, t(`الكمية المضافة ${v.amount.toFixed(0)} g`, `Added ${v.amount.toFixed(0)} g`), pl.X(100), pl.Y(Math.min(120, v.amount)) - 10, { size: 10, color: K.sub, align: 'right' });
    label(ctx, t('القيم تقريبية', 'Values are approximate'), w / 2, h - 16, { size: 10, color: K.sub, align: 'center' });
  },
} satisfies SimModule;
