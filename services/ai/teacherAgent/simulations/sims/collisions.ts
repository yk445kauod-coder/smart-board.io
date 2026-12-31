import type { Bar, DrawCtx, Params, Readout, SimModel, SimModule } from '../types';
import { clear, fitMapper, text } from '../core/draw';
import { num, COLORS } from './util';

const RESET_AFTER = 10;

interface CollModel extends SimModel {
  x1: number;
  x2: number;
  v1: number;
  v2: number;
  t: number;
  hit: boolean;
  ke0: number;
  p: number;
  bars(): Bar[];
}

function create(p: Params): SimModel {
  const m1 = Math.max(0.1, num(p, 'm1', 2));
  const m2 = Math.max(0.1, num(p, 'm2', 1));
  const u1 = num(p, 'v1', 3);
  const u2 = num(p, 'v2', -1);
  const e = Math.min(1, Math.max(0, num(p, 'restitution', 1)));
  // Post-collision velocities for a 1D collision with restitution e.
  const tot = m1 + m2;
  const post1 = (m1 * u1 + m2 * u2 - m2 * e * (u1 - u2)) / tot;
  const post2 = (m1 * u1 + m2 * u2 + m1 * e * (u1 - u2)) / tot;
  const r1 = 0.25 * Math.sqrt(m1);
  const r2 = 0.25 * Math.sqrt(m2);
  const start = (): Pick<CollModel, 'x1' | 'x2' | 'v1' | 'v2' | 't' | 'hit'> => ({
    x1: -6,
    x2: 3,
    v1: u1,
    v2: u2,
    t: 0,
    hit: false,
  });
  const ke0 = 0.5 * m1 * u1 * u1 + 0.5 * m2 * u2 * u2;
  const init = start();
  const sim: CollModel = {
    ...init,
    ke0,
    p: m1 * u1 + m2 * u2,
    step(dt: number) {
      sim.t += dt;
      if (sim.t > RESET_AFTER) Object.assign(sim, start());
      if (!sim.hit && sim.x1 + r1 >= sim.x2 - r2 && sim.v1 > sim.v2) {
        sim.hit = true;
        sim.v1 = post1;
        sim.v2 = post2;
      }
      sim.x1 += sim.v1 * dt;
      sim.x2 += sim.v2 * dt;
    },
    readouts(): Readout[] {
      const ke = 0.5 * m1 * sim.v1 * sim.v1 + 0.5 * m2 * sim.v2 * sim.v2;
      const p = m1 * sim.v1 + m2 * sim.v2;
      return [
        { key: 'v1', label: { ar: 'سرعة الجسم 1', en: 'Speed of body 1' }, value: sim.v1, unit: 'm/s', digits: 2 },
        { key: 'v2', label: { ar: 'سرعة الجسم 2', en: 'Speed of body 2' }, value: sim.v2, unit: 'm/s', digits: 2 },
        { key: 'p', label: { ar: 'كمية الحركة الكلية', en: 'Total momentum' }, value: p, unit: 'kg·m/s', digits: 2 },
        { key: 'ke', label: { ar: 'الطاقة الحركية الكلية', en: 'Total kinetic energy' }, value: ke, unit: 'J', digits: 2 },
      ];
    },
    bars(): Bar[] {
      const ke = 0.5 * m1 * sim.v1 * sim.v1 + 0.5 * m2 * sim.v2 * sim.v2;
      return [{ key: 'ke', label: { ar: 'الطاقة الحركية', en: 'Kinetic energy' }, value: ke, max: Math.max(0.01, ke0), color: COLORS.warm }];
    },
  };
  return sim;
}

export default {
  animated: true,
  create,
  draw(d: DrawCtx, model: SimModel, params: Params) {
    const m = model as CollModel;
    const { ctx, w, h } = d;
    clear(ctx, w, h);
    const map = fitMapper(w, h, -8, 8, -2, 2, 20);
    const r1 = 0.25 * Math.sqrt(Math.max(0.1, num(params, 'm1', 2)));
    const r2 = 0.25 * Math.sqrt(Math.max(0.1, num(params, 'm2', 1)));
    const rail = map.Y(0);
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(0, rail + 26, w, 6);
    const block = (x: number, r: number, color: string, label: string) => {
      const px = map.X(x);
      const size = Math.max(24, r * map.scale * 2);
      ctx.fillStyle = color;
      ctx.fillRect(px - size / 2, rail - size, size, size);
      text(ctx, label, px, rail - size / 2, { size: 15, align: 'center', color: '#ffffff' });
    };
    block(m.x1, r1, COLORS.accent, '1');
    block(m.x2, r2, COLORS.warm, '2');
  },
} satisfies SimModule;
