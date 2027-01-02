import type { Bar, DrawCtx, Params, SimModel, SimModule } from '../../types';
import { card, clamp, K, fmt, label, ro, seg } from './kit';
import { num } from '../util';

interface Mesh {
  Ia: number;
  Ib: number;
  I3: number;
  V1: number;
  V2: number;
  R1: number;
  R2: number;
  R3: number;
}

function solve(p: Params): Mesh {
  const V1 = clamp(num(p, 'v1', 12), 1, 24);
  const V2 = clamp(num(p, 'v2', 6), 1, 24);
  const R1 = clamp(num(p, 'r1', 4), 1, 50);
  const R2 = clamp(num(p, 'r2', 6), 1, 50);
  const R3 = clamp(num(p, 'r3', 12), 1, 50);
  // (R1+R3)·Ia − R3·Ib = V1 ; −R3·Ia + (R2+R3)·Ib = V2 (Cramer's rule)
  const det = (R1 + R3) * (R2 + R3) - R3 * R3;
  const Ia = (V1 * (R2 + R3) + R3 * V2) / det;
  const Ib = ((R1 + R3) * V2 + R3 * V1) / det;
  return { Ia, Ib, I3: Ia - Ib, V1, V2, R1, R2, R3 };
}

export default {
  animated: false,
  create(p: Params): SimModel {
    const s = solve(p);
    return {
      step() {
        // Static solution.
      },
      readouts() {
        const kvl1 = s.V1 - s.R1 * s.Ia - s.R3 * s.I3;
        return [
          ro('Ia', 'تيار الحلقة اليسرى Ia', 'Left loop current Ia', s.Ia, 'A', 3),
          ro('Ib', 'تيار الحلقة اليمنى Ib', 'Right loop current Ib', s.Ib, 'A', 3),
          ro('I3', 'التيار في المقاومة الوسطى', 'Current in middle resistor', s.I3, 'A', 3),
          ro('kvl', 'خطأ قانون كيرشوف (يجب أن يكون صفراً)', 'KVL check (should be 0)', Math.abs(kvl1), 'V', 6),
        ];
      },
      bars(): Bar[] {
        const mx = Math.max(Math.abs(s.Ia), Math.abs(s.Ib), Math.abs(s.I3), 0.001);
        return [
          { key: 'Ia', label: { ar: 'Ia', en: 'Ia' }, value: Math.abs(s.Ia), max: mx, color: K.blue },
          { key: 'Ib', label: { ar: 'Ib', en: 'Ib' }, value: Math.abs(s.Ib), max: mx, color: K.green },
          { key: 'I3', label: { ar: 'I3', en: 'I3' }, value: Math.abs(s.I3), max: mx, color: K.violet },
        ];
      },
    };
  },
  draw(d: DrawCtx, _model: SimModel, params: Params) {
    const s = solve(params);
    const { ctx, w, h } = d;
    const t = (ar: string, en: string) => (d.isAr ? ar : en);
    card(d, t('قوانين كيرشوف (حلقتان)', "Kirchhoff's laws (two loops)"));
    const L = w * 0.2;
    const Rx = w * 0.8;
    const C = w * 0.5;
    const T = h * 0.3;
    const B = h * 0.68;
    const M = (T + B) / 2;
    const col = K.ink;
    seg(ctx, [[L, T], [C, T]], col, 2.5);
    seg(ctx, [[C, T], [Rx, T], [Rx, B]], col, 2.5);
    seg(ctx, [[L, T], [L, B], [C, B]], col, 2.5);
    seg(ctx, [[Rx, B], [C, B]], col, 2.5);
    seg(ctx, [[C, T], [C, B]], col, 2.5);
    // Middle resistor R3.
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = K.violet;
    ctx.lineWidth = 2.5;
    ctx.fillRect(C - 12, M - 24, 24, 48);
    ctx.strokeRect(C - 12, M - 24, 24, 48);
    label(ctx, `R3 = ${fmt(s.R3, 0)} Ω`, C + 18, M + 4, { size: 12, color: K.violet, align: d.isAr ? 'right' : 'left', weight: 700 });
    // Left loop: V1 and R1 on the left side.
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = K.blue;
    ctx.fillRect(L - 12, M - 70 - 12, 24, 30);
    ctx.strokeRect(L - 12, M - 70 - 12, 24, 30);
    seg(ctx, [[L - 12, M - 70], [L + 12, M - 70]], K.blue, 4);
    label(ctx, `R1 = ${fmt(s.R1, 0)} Ω`, L - 20, M - 60, { size: 12, color: K.blue, align: d.isAr ? 'left' : 'right', weight: 700 });
    label(ctx, `V1 = ${fmt(s.V1, 0)} V`, L - 20, M - 90, { size: 12, color: K.blue, align: d.isAr ? 'left' : 'right', weight: 700 });
    // Right loop: V2 and R2 on the right side.
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = K.green;
    ctx.fillRect(Rx - 12, M - 12, 24, 30);
    ctx.strokeRect(Rx - 12, M - 12, 24, 30);
    label(ctx, `R2 = ${fmt(s.R2, 0)} Ω`, Rx + 20, M + 26, { size: 12, color: K.green, align: d.isAr ? 'right' : 'left', weight: 700 });
    label(ctx, `V2 = ${fmt(s.V2, 0)} V`, Rx + 20, M + 8, { size: 12, color: K.green, align: d.isAr ? 'right' : 'left', weight: 700 });
    // Loop current arrows (both clockwise).
    label(ctx, `Ia = ${fmt(s.Ia, 2)} A`, (L + C) / 2, T - 12, { size: 13, color: K.blue, align: 'center', weight: 700 });
    label(ctx, `Ib = ${fmt(s.Ib, 2)} A`, (C + Rx) / 2, T - 12, { size: 13, color: K.green, align: 'center', weight: 700 });
    label(ctx, t('كلتا الحلقتين باتجاه عقارب الساعة', 'Both loop currents are clockwise'), w / 2, h - 34, { size: 12, color: K.sub, align: 'center' });
    label(ctx, t(`التيار في R3 = Ia − Ib = ${fmt(s.I3, 2)} A`, `Current in R3 = Ia − Ib = ${fmt(s.I3, 2)} A`), w / 2, h - 14, { size: 12, color: K.sub, align: 'center' });
  },
} satisfies SimModule;
