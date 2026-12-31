import type { Bar, DrawCtx, Params, Readout, SimModel, SimModule } from '../types';
import { integrate } from '../core/integrate';
import { clear, fitMapper, line, text } from '../core/draw';
import { num, COLORS } from './util';

interface SpringModel extends SimModel {
  x: number;
  v: number;
  k: number;
  m: number;
  e0: number;
  bars(): Bar[];
}

function create(p: Params): SimModel {
  const k = Math.max(0.1, num(p, 'k', 20));
  const mass = Math.max(0.01, num(p, 'mass', 1));
  const x0 = num(p, 'x0', 0.3);
  const b = Math.max(0, num(p, 'damping', 0));
  const sim: SpringModel = {
    x: x0,
    v: 0,
    k,
    m: mass,
    e0: 0.5 * k * x0 * x0,
    step(dt: number) {
      const s = integrate(0, [sim.x, sim.v], dt, dt, (_t, y) => [y[1] ?? 0, -(sim.k * (y[0] ?? 0) + b * (y[1] ?? 0)) / sim.m]);
      sim.x = s[0] ?? 0;
      sim.v = s[1] ?? 0;
    },
    readouts(): Readout[] {
      const ke = 0.5 * sim.m * sim.v * sim.v;
      const pe = 0.5 * sim.k * sim.x * sim.x;
      return [
        { key: 'x', label: { ar: 'الإزاحة', en: 'Displacement' }, value: sim.x, unit: 'm', digits: 3 },
        { key: 'v', label: { ar: 'السرعة', en: 'Velocity' }, value: sim.v, unit: 'm/s', digits: 2 },
        { key: 'T', label: { ar: 'الزمن الدوري', en: 'Period' }, value: 2 * Math.PI * Math.sqrt(sim.m / sim.k), unit: 's', digits: 2 },
        { key: 'E', label: { ar: 'الطاقة الكلية', en: 'Total energy' }, value: ke + pe, unit: 'J', digits: 3 },
      ];
    },
    bars(): Bar[] {
      const ke = 0.5 * sim.m * sim.v * sim.v;
      const pe = 0.5 * sim.k * sim.x * sim.x;
      const max = Math.max(1e-6, sim.e0);
      return [
        { key: 'ke', label: { ar: 'حركية', en: 'Kinetic' }, value: ke, max, color: COLORS.warm },
        { key: 'pe', label: { ar: 'وضع', en: 'Potential' }, value: pe, max, color: COLORS.accent },
      ];
    },
  };
  return sim;
}

export default {
  animated: true,
  create,
  draw(d: DrawCtx, model: SimModel) {
    const m = model as SpringModel;
    const { ctx, w, h } = d;
    clear(ctx, w, h);
    const map = fitMapper(w, h, -0.9, 0.9, -0.5, 0.5, 20);
    const cy = map.Y(0);
    const wallX = map.X(-0.9);
    const blockL = map.X(m.x) - 26;
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(wallX - 14, cy - 70, 14, 140);
    line(ctx, [[map.X(0), cy - 56], [map.X(0), cy + 56]], 'rgba(71,85,105,0.4)', 1, [4, 4]);
    const pts: Array<[number, number]> = [[wallX, cy]];
    const coils = 14;
    const startX = wallX;
    for (let i = 1; i < coils; i++) {
      const fx = startX + ((blockL - startX) * i) / coils;
      pts.push([fx, cy + (i % 2 === 0 ? -14 : 14)]);
    }
    pts.push([blockL, cy]);
    line(ctx, pts, COLORS.ink, 2);
    ctx.fillStyle = COLORS.accent;
    ctx.fillRect(blockL, cy - 26, 52, 52);
    text(ctx, 'm', blockL + 26, cy, { size: 15, align: 'center', color: '#ffffff' });
  },
} satisfies SimModule;
