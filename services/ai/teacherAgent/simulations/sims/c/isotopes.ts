import type { DrawCtx, Params, SimModel, SimModule } from '../../types';
import { card, clamp, K, label, ro, dot, pick, plot } from './kit';
import { num } from '../util';

/** Natural isotope masses (u) and natural abundances (%). */
const SETS = [
  { sym: 'Cl', iso: [{ a: 35, m: 34.969, p: 75.77 }, { a: 37, m: 36.966, p: 24.23 }] },
  { sym: 'Ne', iso: [{ a: 20, m: 19.992, p: 90.48 }, { a: 21, m: 20.994, p: 0.27 }, { a: 22, m: 21.991, p: 9.25 }] },
  { sym: 'C', iso: [{ a: 12, m: 12.0, p: 98.93 }, { a: 13, m: 13.003, p: 1.07 }] },
];
const COL = [K.blue, K.amber, K.green];

/** Abundances after the slider sets the first isotope; the others share the rest in natural ratio. */
function abundances(setIdx: number, pct: number): number[] {
  const s = SETS[setIdx] ?? SETS[0];
  if (!s) return [];
  const nat = s.iso.map((i) => i.p);
  if (nat.length === 2) return [pct, 100 - pct];
  const restNat = nat.slice(1).reduce((a, b) => a + b, 0);
  return [pct, ...nat.slice(1).map((x) => ((100 - pct) * x) / restNat)];
}

function avgMass(setIdx: number, pct: number): number {
  const s = SETS[setIdx] ?? SETS[0];
  if (!s) return 0;
  const f = abundances(setIdx, pct);
  return s.iso.reduce((acc, iso, i) => acc + (iso.m * (f[i] ?? 0)) / 100, 0);
}

function read(p: Params) {
  return {
    set: Math.round(clamp(num(p, 'element', 0), 0, 2)),
    pct: clamp(num(p, 'abundance', 75.77), 0, 100),
  };
}

function create(p: Params): SimModel {
  const v = read(p);
  const m: SimModel & { t: number } = {
    t: 0,
    step(dt: number) {
      m.t += dt;
    },
    readouts() {
      const s = SETS[v.set] ?? SETS[0];
      const f = abundances(v.set, v.pct);
      const first = s?.iso[0];
      return [
        ro('avg', 'متوسط الكتلة الذرية', 'Average atomic mass', avgMass(v.set, v.pct), 'u', 3),
        ro('m1', 'كتلة النظير الأول', 'Mass of first isotope', first?.m ?? 0, 'u', 3),
        ro('f1', 'نسبة النظير الأول', 'Abundance of first isotope', f[0] ?? 0, '%', 2),
        ro('n', 'عدد النظائر', 'Number of isotopes', s?.iso.length ?? 0, '', 0),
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
    card(d, t('النظائر والكتلة الذرية المتوسطة', 'Isotopes and average atomic mass'));
    const s = SETS[v.set] ?? SETS[0];
    const f = abundances(v.set, v.pct);
    // 100 atoms drawn as a grid, coloured by isotope.
    const gx = 36;
    const gy = 64;
    const cell = Math.min((w * 0.42) / 10, (h - 120) / 10);
    let k = 0;
    const counts = (s?.iso ?? []).map((_, i) => Math.round(f[i] ?? 0));
    const sumCounts = counts.reduce((a, b) => a + b, 0);
    if (sumCounts !== 100 && counts.length) counts[0] = (counts[0] ?? 0) + (100 - sumCounts);
    for (let i = 0; i < counts.length; i++) {
      for (let j = 0; j < (counts[i] ?? 0); j++) {
        const c = k % 10;
        const r = Math.floor(k / 10);
        dot(ctx, gx + c * cell + cell / 2, gy + r * cell + cell / 2, cell * 0.38, COL[i] ?? K.teal);
        k++;
      }
    }
    label(ctx, t('كل نقطة = ذرة (من 100)', 'Each dot = one atom (out of 100)'), gx, h - 38, { size: 11, color: K.sub });
    // Bar chart of abundance with isotope masses on the x axis.
    const pl = plot(ctx, [w * 0.56, 70, w - 30, h - 74], [0, 3], [0, 100], t('النظير', 'Isotope'), t('النسبة %', 'Abundance %'));
    (s?.iso ?? []).forEach((iso, i) => {
      const x = pl.X(i + 0.5);
      const top = pl.Y(f[i] ?? 0);
      ctx.fillStyle = COL[i] ?? K.teal;
      ctx.fillRect(x - 22, top, 44, pl.y1 - top);
      label(ctx, `${s?.sym}-${iso.a}`, x, pl.y1 + 14, { size: 11, align: 'center' });
      label(ctx, `${fmtP(f[i] ?? 0)}%`, x, top - 10, { size: 11, align: 'center', color: K.sub });
    });
    label(ctx, t(`المتوسط ${avgMass(v.set, v.pct).toFixed(3)} u`, `Average ${avgMass(v.set, v.pct).toFixed(3)} u`), w * 0.56 + 10, 60, { size: 13, weight: 700, color: K.violet });
  },
} satisfies SimModule;

function fmtP(x: number): string {
  return x.toFixed(1);
}
