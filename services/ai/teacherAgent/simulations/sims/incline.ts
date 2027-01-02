import type { Bar, DrawCtx, Params, Readout, SimModel, SimModule } from '../types';
import { integrate } from '../core/integrate';
import { clear, fitMapper, line, text } from '../core/draw';
import { num, COLORS } from './util';

const LENGTH = 10;

interface InclineModel extends SimModel {
  s: number;
  v: number;
  theta: number;
  mu: number;
  mass: number;
  g: number;
  accel(): number;
  bars(): Bar[];
}

function create(p: Params): SimModel {
  const theta = (Math.max(0, num(p, 'angle', 30)) * Math.PI) / 180;
  const mu = Math.max(0, num(p, 'mu', 0.2));
  const mass = Math.max(0.1, num(p, 'mass', 5));
  const g = Math.max(0.1, num(p, 'g', 9.8));
  const gs = g * Math.sin(theta);
  const mk = mu * g * Math.cos(theta);

  // s is the distance down the slope from the top. Gravity pulls it towards the bottom (larger s).
  const accelAt = (v: number): number => {
    if (Math.abs(v) > 1e-6) return gs - Math.sign(v) * mk;
    return Math.abs(gs) > mk ? gs - Math.sign(gs) * mk : 0;
  };

  const sim: InclineModel = {
    s: 0,
    v: 0,
    theta,
    mu,
    mass,
    g,
    accel: () => accelAt(sim.v),
    step(dt: number) {
      const s = integrate(0, [sim.s, sim.v], dt, dt, (_t, y) => [y[1] ?? 0, accelAt(y[1] ?? 0)]);
      sim.s = s[0] ?? 0;
      sim.v = s[1] ?? 0;
      if (sim.s <= 0) {
        sim.s = 0;
        sim.v = Math.max(0, sim.v);
      }
      if (sim.s >= LENGTH) {
        sim.s = LENGTH;
        sim.v = 0;
      }
    },
    readouts(): Readout[] {
      const friction = sim.mu * sim.mass * sim.g * Math.cos(sim.theta);
      const along = sim.mass * sim.g * Math.sin(sim.theta);
      return [
        { key: 'a', label: { ar: 'التسارع', en: 'Acceleration' }, value: sim.accel(), unit: 'm/s²', digits: 2 },
        { key: 'v', label: { ar: 'السرعة', en: 'Speed' }, value: Math.abs(sim.v), unit: 'm/s', digits: 2 },
        { key: 'f', label: { ar: 'قوة الاحتكاك', en: 'Friction force' }, value: friction, unit: 'N', digits: 1 },
        { key: 'w', label: { ar: 'مركبة الوزن على المستوى', en: 'Weight along slope' }, value: along, unit: 'N', digits: 1 },
      ];
    },
    bars(): Bar[] {
      const friction = sim.mu * sim.mass * sim.g * Math.cos(sim.theta);
      const along = sim.mass * sim.g * Math.sin(sim.theta);
      const max = Math.max(1, sim.mass * sim.g);
      return [
        { key: 'w', label: { ar: 'الوزن', en: 'Weight' }, value: along, max, color: COLORS.warm },
        { key: 'f', label: { ar: 'الاحتكاك', en: 'Friction' }, value: friction, max, color: COLORS.accent },
      ];
    },
  };
  return sim;
}

export default {
  animated: true,
  create,
  draw(d: DrawCtx, model: SimModel) {
    const m = model as InclineModel;
    const { ctx, w, h } = d;
    clear(ctx, w, h);
    const c = Math.cos(m.theta) * LENGTH;
    const sn = Math.sin(m.theta) * LENGTH;
    const map = fitMapper(w, h, -1, c + 1, -1, sn + 1, 24);
    // Slope rises to the right: bottom-left A(0,0), bottom-right B(c,0), top-right C(c,sn).
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.moveTo(map.X(0), map.Y(0));
    ctx.lineTo(map.X(c), map.Y(0));
    ctx.lineTo(map.X(c), map.Y(sn));
    ctx.closePath();
    ctx.fill();
    line(ctx, [[map.X(0), map.Y(0)], [map.X(c), map.Y(sn)]], COLORS.ink, 2);
    const along = m.theta === 0 ? 0 : 1;
    void along;
    // Block position: distance s down from the top C.
    const bx = map.X(c - m.s * Math.cos(m.theta));
    const by = map.Y(sn - m.s * Math.sin(m.theta));
    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(-m.theta);
    ctx.fillStyle = COLORS.accent;
    ctx.fillRect(-22, -40, 44, 40);
    ctx.restore();
    text(ctx, 'm', bx, by - 20, { size: 14, align: 'center', color: '#ffffff' });
    text(ctx, `${Math.round((m.theta * 180) / Math.PI)}°`, map.X(0) + 30, map.Y(0) - 14, { size: 14, color: COLORS.muted });
  },
} satisfies SimModule;
