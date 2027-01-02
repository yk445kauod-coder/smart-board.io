import type { Bar, DrawCtx, Params, Readout, SimModel, SimModule } from '../types';
import { integrate } from '../core/integrate';
import { bob, clear, line } from '../core/draw';
import { finite, num, COLORS } from './util';

interface PendModel extends SimModel {
  theta: number;
  omega: number;
  L: number;
  g: number;
  c: number;
  e0: number;
  bars(): Bar[];
}

function create(p: Params): SimModel {
  const L = Math.max(0.1, num(p, 'length', 1.5));
  const th0 = (num(p, 'angle', 30) * Math.PI) / 180;
  const g = Math.max(0.1, num(p, 'g', 9.8));
  const c = Math.max(0, num(p, 'damping', 0));
  const e0 = g * L * (1 - Math.cos(th0));
  const m: PendModel = {
    theta: th0,
    omega: 0,
    L,
    g,
    c,
    e0,
    step(dt: number) {
      const s = integrate(0, [m.theta, m.omega], dt, dt, (_t, y) => [
        y[1] ?? 0,
        -(m.g / m.L) * Math.sin(y[0] ?? 0) - m.c * (y[1] ?? 0),
      ]);
      m.theta = s[0] ?? 0;
      m.omega = s[1] ?? 0;
    },
    readouts(): Readout[] {
      const ke = 0.5 * Math.pow(m.L * m.omega, 2);
      const pe = m.g * m.L * (1 - Math.cos(m.theta));
      return [
        { key: 'angle', label: { ar: 'الزاوية', en: 'Angle' }, value: (m.theta * 180) / Math.PI, unit: '°', digits: 1 },
        { key: 'omega', label: { ar: 'السرعة الزاوية', en: 'Angular speed' }, value: m.omega, unit: 'rad/s', digits: 2 },
        { key: 'ke', label: { ar: 'الطاقة الحركية', en: 'Kinetic energy' }, value: ke, unit: 'J', digits: 2 },
        { key: 'pe', label: { ar: 'طاقة الوضع', en: 'Potential energy' }, value: pe, unit: 'J', digits: 2 },
        { key: 'T', label: { ar: 'الزمن الدوري (تقريبي)', en: 'Period (approx.)' }, value: 2 * Math.PI * Math.sqrt(m.L / m.g), unit: 's', digits: 2 },
      ];
    },
    bars(): Bar[] {
      const ke = 0.5 * Math.pow(m.L * m.omega, 2);
      const pe = m.g * m.L * (1 - Math.cos(m.theta));
      const max = Math.max(0.01, m.e0);
      return [
        { key: 'ke', label: { ar: 'حركية', en: 'Kinetic' }, value: ke, max, color: COLORS.warm },
        { key: 'pe', label: { ar: 'وضع', en: 'Potential' }, value: pe, max, color: COLORS.accent },
      ];
    },
  };
  return m;
}

export default {
  animated: true,
  create,
  draw(d: DrawCtx, model: SimModel) {
    const m = model as PendModel;
    const { ctx, w, h } = d;
    clear(ctx, w, h);
    const pxm = (h * 0.55) / 3;
    const px = w / 2;
    const py = 30;
    const rod = finite(m.L) * pxm;
    const bx = px + rod * Math.sin(m.theta);
    const by = py + rod * Math.cos(m.theta);
    line(ctx, [[px, py - 8], [px, h - 20]], 'rgba(71,85,105,0.35)', 1, [4, 4]);
    line(ctx, [[px, py], [bx, by]], COLORS.rod, 3);
    ctx.beginPath();
    ctx.arc(px, py, 5, 0, Math.PI * 2);
    ctx.fillStyle = COLORS.rod;
    ctx.fill();
    bob(ctx, bx, by, 14, COLORS.ball);
  },
} satisfies SimModule;
