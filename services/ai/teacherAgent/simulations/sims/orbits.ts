import type { DrawCtx, Params, Readout, SimModel, SimModule } from '../types';
import { integrate } from '../core/integrate';
import { bob, clear, fitMapper, line } from '../core/draw';
import { finite, num, COLORS } from './util';

interface OrbitModel extends SimModel {
  x: number;
  y: number;
  vx: number;
  vy: number;
  M: number;
  trail: Array<[number, number]>;
  t: number;
}

function create(p: Params): SimModel {
  const M = Math.max(0.1, num(p, 'mass', 4));
  const r0 = Math.max(0.5, num(p, 'radius', 3));
  const f = num(p, 'speed', 1);
  const v = f * Math.sqrt(M / r0); // G = 1; f = 1 is a circular orbit
  const sim: OrbitModel = {
    x: r0,
    y: 0,
    vx: 0,
    vy: v,
    M,
    t: 0,
    trail: [[r0, 0]],
    step(dt: number) {
      const s = integrate(sim.t, [sim.x, sim.y, sim.vx, sim.vy], sim.t + dt, dt, (_t, y) => {
        const x = y[0] ?? 0;
        const yy = y[1] ?? 0;
        const r3 = Math.max(1e-6, Math.pow(x * x + yy * yy, 1.5));
        return [y[2] ?? 0, y[3] ?? 0, (-sim.M * x) / r3, (-sim.M * yy) / r3];
      });
      sim.t += dt;
      sim.x = s[0] ?? 0;
      sim.y = s[1] ?? 0;
      sim.vx = s[2] ?? 0;
      sim.vy = s[3] ?? 0;
      sim.trail.push([sim.x, sim.y]);
      if (sim.trail.length > 500) sim.trail.shift();
    },
    readouts(): Readout[] {
      const r = Math.hypot(sim.x, sim.y);
      const sp = Math.hypot(sim.vx, sim.vy);
      const energy = 0.5 * sp * sp - sim.M / Math.max(r, 1e-6);
      const ang = sim.x * sim.vy - sim.y * sim.vx;
      return [
        { key: 'r', label: { ar: 'البعد عن المركز', en: 'Distance from centre' }, value: r, unit: '', digits: 2 },
        { key: 'v', label: { ar: 'السرعة', en: 'Speed' }, value: sp, unit: '', digits: 2 },
        { key: 'E', label: { ar: 'الطاقة النوعية', en: 'Specific energy' }, value: energy, unit: '', digits: 2 },
        { key: 'L', label: { ar: 'العزم الزاوي (محفوظ)', en: 'Angular momentum (conserved)' }, value: ang, unit: '', digits: 2 },
      ];
    },
  };
  return sim;
}

export default {
  animated: true,
  create,
  draw(d: DrawCtx, model: SimModel) {
    const m = model as OrbitModel;
    const { ctx, w, h } = d;
    clear(ctx, w, h);
    const map = fitMapper(w, h, -7, 7, -7, 7, 20);
    const cx = map.X(0);
    const cy = map.Y(0);
    ctx.strokeStyle = COLORS.grid;
    ctx.beginPath();
    ctx.arc(cx, cy, Math.abs(map.X(3) - cx), 0, Math.PI * 2);
    ctx.stroke();
    line(ctx, m.trail.map(([x, y]) => [map.X(finite(x)), map.Y(finite(y))] as [number, number]), COLORS.accent, 2);
    ctx.beginPath();
    ctx.arc(cx, cy, 12, 0, Math.PI * 2);
    ctx.fillStyle = COLORS.warm;
    ctx.fill();
    bob(ctx, map.X(m.x), map.Y(m.y), 7, COLORS.ball);
  },
} satisfies SimModule;
