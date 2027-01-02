import type { Bar, DrawCtx, Params, SimModel, SimModule } from '../../types';
import { K, box, card, clamp, fmt, label, meter, ro, tr } from './kit';
import { fitLabel, fitLegend } from './layout';
import { flag, num, rng } from '../util';

const CROSSES: [string, string][] = [
  ['Aa', 'Aa'],
  ['AA', 'aa'],
  ['Aa', 'aa'],
];

/** All gametes for a list of traits: one allele per trait, every combination. */
function gametes(traits: string[]): string[] {
  let out: string[] = [''];
  for (const t of traits) {
    const next: string[] = [];
    for (const s of out) {
      next.push(s + (t[0] ?? ''));
      next.push(s + (t[1] ?? ''));
    }
    out = next;
  }
  return out;
}

/** Two alleles as a genotype, capital letter first (Aa, never aA). */
function pairOf(x: string, y: string): string {
  return x === x.toUpperCase() ? x + y : y + x;
}

interface Cell {
  geno: string;
  dom: number;
}

interface PS extends SimModel {
  g1: string[];
  g2: string[];
  nT: number;
  cells: Cell[];
  n: number;
  obs: number;
  acc: number;
  speed: number;
  rnd: () => number;
}

function create(p: Params): SimModel {
  const dihy = flag(p, 'dihybrid', false);
  const cross = Math.round(clamp(num(p, 'cross', 0), 0, 2));
  const cr = CROSSES[cross] ?? CROSSES[0] ?? ['Aa', 'Aa'];
  const traitsA = dihy ? ['Aa', 'Bb'] : [cr[0]];
  const traitsB = dihy ? ['Aa', 'Bb'] : [cr[1]];
  const g1 = gametes(traitsA);
  const g2 = gametes(traitsB);
  const nT = traitsA.length;
  const cells: Cell[] = [];
  for (const a of g1) {
    for (const b of g2) {
      let geno = '';
      let dom = 0;
      for (let k = 0; k < nT; k++) {
        const pr = pairOf(a[k] ?? '', b[k] ?? '');
        geno += pr;
        if (/[A-Z]/.test(pr)) dom += 1;
      }
      cells.push({ geno, dom });
    }
  }
  const m: PS = {
    g1,
    g2,
    nT,
    cells,
    n: 0,
    obs: 0,
    acc: 0,
    speed: clamp(num(p, 'speed', 4), 1, 20),
    rnd: rng(42),
    step(dt: number) {
      m.acc += clamp(dt, 0, 0.1) * m.speed;
      while (m.acc >= 1) {
        m.acc -= 1;
        const idx = Math.min(m.cells.length - 1, Math.floor(m.rnd() * m.cells.length));
        m.n += 1;
        if (m.cells[idx]?.dom === m.nT) m.obs += 1;
      }
    },
    readouts() {
      const exp = m.cells.filter((c) => c.dom === m.nT).length / m.cells.length;
      return [
        ro('squares', 'عدد المربعات', 'Squares in the grid', m.cells.length, '', 0),
        ro('exp', 'المتوقع: كل الصفات سائدة', 'Expected: all traits dominant', exp, '', 3),
        ro('obs', 'الملاحظ من الأبناء المحاكاة', 'Observed in simulated children', m.n ? m.obs / m.n : 0, '', 3),
        ro('n', 'عدد الأبناء المحاكاة', 'Simulated children', m.n, '', 0),
      ];
    },
    bars(): Bar[] {
      const exp = m.cells.filter((c) => c.dom === m.nT).length / m.cells.length;
      return [
        { key: 'exp', label: { ar: 'المتوقع', en: 'Expected' }, value: exp, max: 1, color: K.blue },
        { key: 'obs', label: { ar: 'الملاحظ', en: 'Observed' }, value: m.n ? m.obs / m.n : 0, max: 1, color: K.violet },
      ];
    },
  };
  return m;
}

export default {
  animated: true,
  create,
  draw(d: DrawCtx, model: SimModel, prm: Params) {
    const m = model as PS;
    const { ctx, w, h } = d;
    card(d, tr(d, 'مربع بانيت والتهجين', 'Punnett square and crosses'));
    const cross = Math.round(clamp(num(prm, 'cross', 0), 0, 2));
    const dihy = flag(prm, 'dihybrid', false);
    const cr = CROSSES[cross] ?? ['Aa', 'Aa'];
    const parents = dihy ? 'AaBb × AaBb' : `${cr[0]} × ${cr[1]}`;
    fitLabel(ctx, tr(d, `الأبوان: ${parents}`, `Parents: ${parents}`), 26, w - 26, 52, { size: 13, color: K.sub, align: d.isAr ? 'right' : 'left' });
    const n2 = m.g2.length;
    const n1 = m.g1.length;
    const x0 = 66;
    const y0 = 84;
    const cell = Math.min((w * 0.56 - x0) / n2, (h - y0 - 40) / n1, 64);
    m.g2.forEach((g, j) => label(ctx, g, x0 + (j + 0.5) * cell, y0 - 12, { size: 12, color: K.sub, align: 'center', weight: 700 }));
    m.g1.forEach((g, i) => label(ctx, g, x0 - 12, y0 + (i + 0.5) * cell, { size: 12, color: K.sub, align: 'right', weight: 700 }));
    for (let i = 0; i < n1; i++) {
      for (let j = 0; j < n2; j++) {
        const c = m.cells[i * n2 + j];
        if (!c) continue;
        const a = 0.14 + 0.72 * (c.dom / m.nT);
        box(ctx, x0 + j * cell + 2, y0 + i * cell + 2, cell - 4, cell - 4, 8, `rgba(37,99,235,${a.toFixed(3)})`, '#cbd5e1');
        label(ctx, c.geno, x0 + (j + 0.5) * cell, y0 + (i + 0.5) * cell, { size: Math.min(15, cell * 0.28), color: a > 0.5 ? '#ffffff' : K.ink, align: 'center', weight: 700 });
      }
    }
    // Right panel: expected against observed.
    const px = w * 0.6;
    const exp = m.cells.filter((c) => c.dom === m.nT).length / m.cells.length;
    const obs = m.n ? m.obs / m.n : 0;
    fitLabel(ctx, tr(d, 'كل الصفات سائدة', 'All traits dominant'), px, w - 16, 96, { size: 13, weight: 700, align: d.isAr ? 'right' : 'left' });
    fitLabel(ctx, tr(d, `المتوقع ${fmt(exp * 100, 0)}%`, `Expected ${fmt(exp * 100, 0)}%`), px, w - 16, 122, { size: 12, color: K.sub, align: d.isAr ? 'right' : 'left' });
    meter(ctx, px, 132, w - px - 24, 14, exp, K.blue);
    fitLabel(ctx, tr(d, `الملاحظ ${fmt(obs * 100, 0)}% (${m.n} ابن)`, `Observed ${fmt(obs * 100, 0)}% (${m.n} children)`), px, w - 16, 164, { size: 12, color: K.sub, align: d.isAr ? 'right' : 'left' });
    meter(ctx, px, 174, w - px - 24, 14, obs, K.violet);
    fitLegend(ctx, d.isAr ? w - 20 : 26, 258, K.blue, tr(d, 'مربع أزرق غامق = كل الصفات سائدة', 'Dark blue = all traits dominant'), d.isAr, 26, w - 26);
    fitLegend(ctx, d.isAr ? w - 20 : 26, 278, '#cbd5e1', tr(d, 'مربع فاتح = فيه صفة متنحية', 'Light = a recessive trait shows'), d.isAr, 26, w - 26);
  },
} satisfies SimModule;
