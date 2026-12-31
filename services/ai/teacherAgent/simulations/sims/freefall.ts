import type { DrawCtx, Params, Readout, SimModel, SimModule } from '../types';
import { integrate } from '../core/integrate';
import { arrow, bob, clear, fitMapper, line } from '../core/draw';
import { num, COLORS } from './util';

interface FallModel extends SimModel {
  y: number;
  v: number;
  t: number;
  landed: boolean;
  vt: number;
  h0: number;
}

function create(p: Params): SimModel {
  const mass = Math.max(0.1, num(p, 'mass', 10));
  const c = Math.max(0.01, num(p, 'drag', 0.5));
  const g = Math.max(0.1, num(p, 'g', 9.8));
  const h0 = Math.max(1, num(p, 'height', 100));
  const sim: FallModel = {
    y: h0,
    v: 0,
    t: 0,
    landed: false,
    vt: Math.sqrt((mass * g) / c),
    h0,
    step(dt: number) {
      if (sim.landed) return;
      // Drag force c*v*|v| points up while falling down: acceleration = g - (c/m)*v*|v|.
      const s = integrate(sim.t, [sim.y, sim.v], sim.t + dt, dt, (_t, y) => {
        const vel = y[1] ?? 0;
        return [vel, g - (c / mass) * vel * Math.abs(vel)];
      });
      sim.t += dt;
      sim.y = s[0] ?? 0;
      sim.v = s[1] ?? 0;
      if (sim.y <= 0) {
        sim.y = 0;
        sim.landed = true;
      }
    },
    readouts(): Readout[] {
      return [
        { key: 't', label: { ar: 'الزمن', en: 'Time' }, value: sim.t, unit: 's', digits: 2 },
        { key: 'y', label: { ar: 'الارتفاع', en: 'Height' }, value: sim.y, unit: 'm', digits: 1 },
        { key: 'v', label: { ar: 'السرعة', en: 'Speed' }, value: Math.abs(sim.v), unit: 'm/s', digits: 1 },
        { key: 'vt', label: { ar: 'السرعة الحدية', en: 'Terminal speed' }, value: sim.vt, unit: 'm/s', digits: 1 },
      ];
    },
  };
  return sim;
}

export default {
  animated: true,
  create,
  draw(d: DrawCtx, model: SimModel) {
    const m = model as FallModel;
    const { ctx, w, h } = d;
    clear(ctx, w, h);
    const top = Math.max(110, m.h0 * 1.05);
    const map = fitMapper(w, h, -1, 1, -4, top, 24);
    const groundY = map.Y(0);
    ctx.fillStyle = '#dcfce7';
    ctx.fillRect(0, groundY, w, h - groundY);
    line(ctx, [[w / 2, map.Y(top)], [w / 2, groundY]], 'rgba(71,85,105,0.3)', 1, [4, 4]);
    const bx = w / 2;
    const by = map.Y(m.y);
    bob(ctx, bx, by, 13, COLORS.ball);
    arrow(ctx, bx + 26, by, bx + 26, by + Math.min(120, m.v * 6), COLORS.accent);
  },
} satisfies SimModule;
