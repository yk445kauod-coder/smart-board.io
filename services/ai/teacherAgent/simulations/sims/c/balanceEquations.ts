import type { DrawCtx, Params, SimModel, SimModule } from '../../types';
import { card, clamp, K, label, ro, pick, meter, rr } from './kit';
import { num } from '../util';

export interface Species {
  f: string;
  el: Record<string, number>;
}

export interface Equation {
  ar: string;
  reac: Species[];
  prod: Species[];
  /** The balanced coefficients, reactants first. */
  ans: number[];
}

const sp = (f: string, el: Record<string, number>): Species => ({ f, el });

export const EQUATIONS: Equation[] = [
  { ar: 'الهيدروجين مع الأكسجين', reac: [sp('H₂', { H: 2 }), sp('O₂', { O: 2 })], prod: [sp('H₂O', { H: 2, O: 1 })], ans: [2, 1, 2] },
  { ar: 'صدأ الحديد', reac: [sp('Fe', { Fe: 1 }), sp('O₂', { O: 2 })], prod: [sp('Fe₂O₃', { Fe: 2, O: 3 })], ans: [4, 3, 2] },
  { ar: 'احتراق الميثان', reac: [sp('CH₄', { C: 1, H: 4 }), sp('O₂', { O: 2 })], prod: [sp('CO₂', { C: 1, O: 2 }), sp('H₂O', { H: 2, O: 1 })], ans: [1, 2, 1, 2] },
  { ar: 'الألومنيوم مع حمض الهيدروكلوريك', reac: [sp('Al', { Al: 1 }), sp('HCl', { H: 1, Cl: 1 })], prod: [sp('AlCl₃', { Al: 1, Cl: 3 }), sp('H₂', { H: 2 })], ans: [2, 6, 2, 3] },
  { ar: 'احتراق البروبان', reac: [sp('C₃H₈', { C: 3, H: 8 }), sp('O₂', { O: 2 })], prod: [sp('CO₂', { C: 1, O: 2 }), sp('H₂O', { H: 2, O: 1 })], ans: [1, 5, 3, 4] },
];

/** Atom totals on each side for given coefficients (reactants then products). */
export function tally(eq: Equation, coef: number[]): { left: Record<string, number>; right: Record<string, number> } {
  const left: Record<string, number> = {};
  const right: Record<string, number> = {};
  eq.reac.forEach((s, i) => {
    for (const [e, n] of Object.entries(s.el)) left[e] = (left[e] ?? 0) + n * (coef[i] ?? 1);
  });
  eq.prod.forEach((s, i) => {
    for (const [e, n] of Object.entries(s.el)) right[e] = (right[e] ?? 0) + n * (coef[eq.reac.length + i] ?? 1);
  });
  return { left, right };
}

/** True when every element has the same count on both sides. */
export function isBalanced(eq: Equation, coef: number[]): boolean {
  const { left, right } = tally(eq, coef);
  const keys = new Set([...Object.keys(left), ...Object.keys(right)]);
  return [...keys].every((k) => (left[k] ?? 0) === (right[k] ?? 0));
}

function read(p: Params) {
  const idx = Math.round(clamp(num(p, 'eq', 0), 0, EQUATIONS.length - 1));
  const eq = EQUATIONS[idx] ?? EQUATIONS[0];
  const n = eq ? eq.reac.length + eq.prod.length : 2;
  const coef: number[] = [];
  for (let i = 0; i < n; i++) coef.push(Math.round(clamp(num(p, `c${i + 1}`, 1), 1, 9)));
  return { idx, eq, coef };
}

function create(p: Params): SimModel {
  const v = read(p);
  const m: SimModel = {
    step() {
      /* static */
    },
    readouts() {
      if (!v.eq) return [];
      const ok = isBalanced(v.eq, v.coef);
      const { left, right } = tally(v.eq, v.coef);
      const keys = Object.keys({ ...left, ...right });
      const diff = keys.reduce((a, k) => a + Math.abs((left[k] ?? 0) - (right[k] ?? 0)), 0);
      return [
        ro('bal', 'المعادلة موزونة؟ (1 = نعم)', 'Equation balanced? (1 = yes)', ok ? 1 : 0, '', 0),
        ro('diff', 'فرق عدد الذرات', 'Atom count difference', diff, '', 0),
      ];
    },
  };
  return m;
}

export { create, read };

export default {
  animated: false,
  create,
  draw(d: DrawCtx, _model: SimModel, params: Params) {
    const { ctx, w, h } = d;
    const t = pick(d);
    const v = read(params);
    card(d, t('موازنة المعادلات الكيميائية', 'Balancing chemical equations'));
    if (!v.eq) return;
    const eq = v.eq;
    const names = [...eq.reac, ...eq.prod];
    const parts = names.map((s, i) => `${i === eq.reac.length ? ' → ' : i > 0 ? ' + ' : ''}${i < eq.reac.length ? `${v.coef[i]} ${s.f}` : `${v.coef[i]} ${s.f}`}`);
    const eqText = eq.reac.map((s, i) => `${v.coef[i]}${s.f}`).join(' + ') + ' → ' + eq.prod.map((s, i) => `${v.coef[eq.reac.length + i]}${s.f}`).join(' + ');
    void parts;
    label(ctx, t(eq.ar, eq.ar), w / 2, 60, { size: 13, color: K.sub, align: 'center' });
    label(ctx, eqText, w / 2, 90, { size: 17, weight: 700, align: 'center' });
    const { left, right } = tally(eq, v.coef);
    const keys = Object.keys({ ...left, ...right });
    const ok = isBalanced(eq, v.coef);
    const top = 130;
    const rowH = Math.min(44, (h - 220) / Math.max(1, keys.length));
    const maxN = Math.max(1, ...keys.map((k) => Math.max(left[k] ?? 0, right[k] ?? 0)));
    const barW = (w - 200) * 0.5;
    keys.forEach((k, i) => {
      const y = top + i * rowH;
      label(ctx, k, w / 2, y + 10, { size: 13, weight: 700, align: 'center' });
      const lv = left[k] ?? 0;
      const rv = right[k] ?? 0;
      label(ctx, String(lv), 110, y + 10, { size: 13, align: 'right' });
      meter(ctx, 120, y + 2, barW * (lv / maxN) + 4, 16, 1, lv === rv ? K.green : K.amber);
      label(ctx, String(rv), w - 110, y + 10, { size: 13, align: 'left' });
      meter(ctx, w - 120 - (barW * (rv / maxN) + 4), y + 2, barW * (rv / maxN) + 4, 16, 1, lv === rv ? K.green : K.amber);
    });
    label(ctx, t('المتفاعلات', 'Reactants'), 120, h - 80, { size: 12, color: K.sub });
    label(ctx, t('النواتج', 'Products'), w - 120, h - 80, { size: 12, color: K.sub, align: 'right' });
    rr(ctx, w / 2 - 110, h - 60, 220, 26, 13);
    ctx.fillStyle = ok ? K.green : K.amber;
    ctx.fill();
    label(ctx, ok ? t('متوازنة: عدد كل ذرة متساو', 'Balanced: every atom count matches') : t('غير متوازنة: غيّر المعاملات', 'Not balanced: change the coefficients'), w / 2, h - 47, { size: 12, weight: 700, color: '#ffffff', align: 'center' });
  },
} satisfies SimModule;
