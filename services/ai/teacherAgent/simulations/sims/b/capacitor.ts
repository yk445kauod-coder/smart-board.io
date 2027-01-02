import type { Bar, DrawCtx, Params, SimModel, SimModule } from '../../types';
import { card, clamp, K, fmt, label, ro, seg, rr } from './kit';
import { num } from '../util';

const EPS0 = 8.85e-12;
const CHARGE_TIME = 2; // seconds to fill up in the picture

interface CapCalc {
  C: number; // farads
  V: number;
  d: number; // metres
  kappa: number;
}

function calc(p: Params): CapCalc {
  const A = clamp(num(p, 'area', 200), 10, 400) * 1e-4;
  const d = clamp(num(p, 'gap', 4), 1, 10) * 1e-3;
  const kappa = clamp(num(p, 'kappa', 1), 1, 10);
  const V = clamp(num(p, 'volts', 9), 1, 12);
  return { C: (EPS0 * kappa * A) / d, V, d, kappa };
}

interface CapModel extends SimModel {
  t: number;
  c: CapCalc;
}

function create(p: Params): SimModel {
  const c = calc(p);
  const m: CapModel = {
    t: 0,
    c,
    step(dt: number) {
      m.t += dt;
    },
    readouts() {
      const frac = Math.min(1, m.t / CHARGE_TIME);
      const Q = c.C * c.V * frac;
      const U = 0.5 * c.C * c.V * c.V * frac * frac;
      return [
        ro('C', 'السعة', 'Capacitance', c.C * 1e12, 'pF', 2),
        ro('Q', 'الشحنة المخزنة', 'Stored charge', Q * 1e9, 'nC', 2),
        ro('U', 'الطاقة المخزنة', 'Stored energy', U * 1e12, 'pJ', 1),
        ro('E', 'المجال بين اللوحين', 'Field between plates', c.V / c.d / 1000, 'kV/m', 2),
      ];
    },
    bars(): Bar[] {
      const frac = Math.min(1, m.t / CHARGE_TIME);
      return [{ key: 'charge', label: { ar: 'امتلاء الشحنة', en: 'Charge filled' }, value: frac * 100, max: 100, color: K.blue }];
    },
  };
  return m;
}

export default {
  animated: true,
  create,
  draw(d: DrawCtx, model: SimModel) {
    const m = model as CapModel;
    const { ctx, w, h } = d;
    const t = (ar: string, en: string) => (d.isAr ? ar : en);
    card(d, t('المكثف ذو اللوحين', 'Parallel-plate capacitor'));
    const frac = Math.min(1, m.t / CHARGE_TIME);
    const cx = w / 2;
    const top = h * 0.3;
    const bot = h * 0.66;
    const plateW = Math.min(w * 0.5, 240);
    const gapPx = 40 + (m.c.d / 0.01) * 110 * 0.6; // wider gap for bigger d
    const left = cx - plateW / 2;
    const rightX = cx + plateW / 2;
    const yTop = bot - gapPx - 14;
    const yBot = bot;
    // Dielectric slab.
    if (m.c.kappa > 1) {
      ctx.fillStyle = 'rgba(124,58,237,' + (0.12 + 0.05 * Math.min(m.c.kappa, 8)).toFixed(2) + ')';
      ctx.fillRect(left + 6, yTop + 14, plateW - 12, gapPx - 0);
    }
    // Plates.
    ctx.fillStyle = K.sub;
    rr(ctx, left, yTop - 2, plateW, 14, 3);
    ctx.fill();
    ctx.fillStyle = K.sub;
    rr(ctx, left, yBot, plateW, 14, 3);
    ctx.fill();
    // Charge dots grow with the fill fraction.
    const n = Math.round(10 * frac);
    for (let i = 0; i < n; i++) {
      const x = left + 14 + (i * (plateW - 28)) / 10;
      ctx.fillStyle = K.red;
      ctx.beginPath();
      ctx.arc(x, yTop - 10, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = K.blue;
      ctx.beginPath();
      ctx.arc(x, yBot + 22, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    // Field lines between plates.
    for (let i = 1; i < 6; i++) {
      const x = left + (i * plateW) / 6;
      seg(ctx, [[x, yTop + 12], [x, yBot]], K.amber, 1.5, [4, 4]);
    }
    // Battery.
    seg(ctx, [[left + 10, yTop - 2], [left + 10, 90], [cx - 30, 90]], K.ink, 1.5);
    seg(ctx, [[rightX - 10, yBot], [rightX - 10, 120], [cx + 30, 120]], K.ink, 1.5);
    label(ctx, `${fmt(m.c.V, 0)} V`, cx, 84, { size: 13, color: K.ink, align: 'center', weight: 700 });
    label(ctx, m.c.kappa > 1 ? t(`عازل κ = ${fmt(m.c.kappa, 1)}`, `Dielectric κ = ${fmt(m.c.kappa, 1)}`) : t('هواء أو فراغ', 'Air or vacuum'), cx, yTop + gapPx / 2 + 8, { size: 12, color: K.violet, align: 'center' });
    label(ctx, t(`المسافة ${fmt(m.c.d * 1000, 1)} مم`, `Gap ${fmt(m.c.d * 1000, 1)} mm`), rightX + 14, (yTop + yBot) / 2, { size: 11, color: K.sub, align: d.isAr ? 'right' : 'left' });
    label(ctx, t('C = ε₀·κ·A ÷ d', 'C = ε₀·κ·A ÷ d'), w / 2, h - 22, { size: 13, color: K.sub, align: 'center' });
  },
} satisfies SimModule;
