import type { DrawCtx, Params, SimModel, SimModule } from '../../types';
import { card, clamp, K, label, ro, pick, dot } from './kit';
import { num, rng } from '../util';

const H2M = 2.016;
const GASES = [
  { ar: 'الهيدروجين H₂', en: 'Hydrogen H₂', m: 2.016, col: K.blue },
  { ar: 'الهيليوم He', en: 'Helium He', m: 4.003, col: K.teal },
  { ar: 'النيتروجين N₂', en: 'Nitrogen N₂', m: 28.01, col: K.amber },
  { ar: 'الأكسجين O₂', en: 'Oxygen O₂', m: 32.0, col: K.violet },
  { ar: 'ثاني أكسيد الكربون CO₂', en: 'Carbon dioxide CO₂', m: 44.01, col: K.pink },
];
const FALLBACK = { ar: 'الهيدروجين H₂', en: 'Hydrogen H₂', m: 2.016, col: K.blue };
const TOTAL = 40;

function gasAt(i: number) {
  return GASES[i] ?? GASES[0] ?? FALLBACK;
}

function read(p: Params) {
  return { gas: Math.round(clamp(num(p, 'gas', 2), 0, 4)) };
}

/** Molecules that have leaked out by time t (deterministic count for display). */
function escaped(t: number, rate: number): number {
  return Math.min(TOTAL, Math.floor(t * 6 * rate));
}

interface GR extends SimModel {
  t: number;
  rate: number;
  pos: Array<{ x: number; y: number }>;
}

function create(p: Params): GR {
  const v = read(p);
  const g = gasAt(v.gas);
  const rate = Math.sqrt(H2M / g.m);
  const rand = rng(9);
  const pos: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < TOTAL; i++) pos.push({ x: rand(), y: rand() });
  const m: GR = {
    t: 0,
    rate,
    pos,
    step(dt: number) {
      m.t += dt;
    },
    readouts() {
      return [
        ro('M', 'الكتلة المولية', 'Molar mass', g.m, 'g/mol', 2),
        ro('rel', 'سرعة الانتشار مقارنة بالهيدروجين', 'Rate relative to hydrogen', rate, '', 3),
        ro('esc', 'جزيئات خرجت من الثقب', 'Molecules escaped', escaped(m.t, rate), '', 0),
      ];
    },
  };
  return m;
}

export default {
  animated: true,
  create,
  draw(d: DrawCtx, model: SimModel, params: Params) {
    const m = model as GR;
    const { ctx, w, h } = d;
    const t = pick(d);
    const v = read(params);
    const g = gasAt(v.gas);
    card(d, t("الانتشار والتسرب وقانون جراهام", "Effusion and Graham's law"));
    const top = 80;
    const bot = h - 80;
    const mid = (top + bot) / 2;
    const midX = w * 0.5;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(w * 0.06, top, w * 0.88, bot - top);
    ctx.strokeStyle = K.sub;
    ctx.lineWidth = 2;
    ctx.strokeRect(w * 0.06, top, w * 0.88, bot - top);
    // Dividing wall with a small hole in the middle.
    ctx.fillStyle = K.sub;
    ctx.fillRect(midX - 3, top, 6, mid - 12 - top);
    ctx.fillRect(midX - 3, mid + 12, 6, bot - mid - 12);
    const esc = escaped(m.t, m.rate);
    m.pos.forEach((q, i) => {
      const inRight = i >= TOTAL - esc;
      const x = inRight ? midX + 10 + q.x * (w * 0.44 - 20) : w * 0.06 + 10 + q.x * (midX - w * 0.06 - 20);
      const y = top + 10 + q.y * (bot - top - 20);
      dot(ctx, x, y, 4.5, g.col);
    });
    label(ctx, t('قبل الثقب', 'Before the hole'), w * 0.26, bot + 16, { size: 12, align: 'center', color: K.sub });
    label(ctx, t('بعد الثقب', 'After the hole'), w * 0.74, bot + 16, { size: 12, align: 'center', color: K.sub });
    label(ctx, d.isAr ? g.ar : g.en, w / 2, h - 44, { size: 13, weight: 700, align: 'center', color: g.col });
    label(ctx, t(`الزمن ${m.t.toFixed(1)} s`, `Time ${m.t.toFixed(1)} s`), w / 2, h - 22, { size: 12, color: K.sub, align: 'center' });
  },
} satisfies SimModule;
