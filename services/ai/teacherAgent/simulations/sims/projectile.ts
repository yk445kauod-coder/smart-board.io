import type { DrawCtx, Params, Readout, SimModel, SimModule } from '../types';
import { integrate } from '../core/integrate';
import { bob, clear, fitMapper, line } from '../core/draw';
import { finite, flag, num, COLORS } from './util';

interface ProjModel extends SimModel {
  x: number;
  y: number;
  vx: number;
  vy: number;
  t: number;
  landed: boolean;
  trail: Array<[number, number]>;
  range: number;
  height: number;
}

function create(p: Params): SimModel {
  const v0 = num(p, 'v0', 20);
  const ang = (num(p, 'angle', 45) * Math.PI) / 180;
  const g = Math.max(0.1, num(p, 'g', 9.8));
  const h0 = num(p, 'h0', 0);
  const vx0 = v0 * Math.cos(ang);
  const vy0 = v0 * Math.sin(ang);
  const flight = (vy0 + Math.sqrt(vy0 * vy0 + 2 * g * h0)) / g;
  const m: ProjModel = {
    x: 0,
    y: h0,
    vx: vx0,
    vy: vy0,
    t: 0,
    landed: false,
    trail: [[0, h0]],
    range: vx0 * flight,
    height: h0 + (vy0 * vy0) / (2 * g),
    step(dt: number) {
      if (m.landed) return;
      const s = integrate(m.t, [m.x, m.y, m.vx, m.vy], m.t + dt, dt, (_t, y) => [y[2] ?? 0, y[3] ?? 0, 0, -g]);
      m.t += dt;
      m.x = s[0] ?? 0;
      m.y = s[1] ?? 0;
      m.vx = s[2] ?? 0;
      m.vy = s[3] ?? 0;
      if (m.y <= 0) {
        m.y = 0;
        m.landed = true;
      }
      m.trail.push([m.x, m.y]);
      if (m.trail.length > 400) m.trail.shift();
    },
    readouts(): Readout[] {
      return [
        { key: 't', label: { ar: 'الزمن', en: 'Time' }, value: m.t, unit: 's', digits: 2 },
        { key: 'x', label: { ar: 'المسافة الأفقية', en: 'Horizontal distance' }, value: m.x, unit: 'm', digits: 1 },
        { key: 'y', label: { ar: 'الارتفاع', en: 'Height' }, value: m.y, unit: 'm', digits: 1 },
        { key: 'v', label: { ar: 'السرعة', en: 'Speed' }, value: Math.hypot(m.vx, m.vy), unit: 'm/s', digits: 1 },
        { key: 'R', label: { ar: 'المدى الكلي', en: 'Total range' }, value: m.range, unit: 'm', digits: 1 },
        { key: 'H', label: { ar: 'أقصى ارتفاع', en: 'Max height' }, value: m.height, unit: 'm', digits: 1 },
      ];
    },
  };
  return m;
}

export default {
  animated: true,
  create,
  draw(d: DrawCtx, model: SimModel, params: Params) {
    const m = model as ProjModel;
    const { ctx, w, h } = d;
    clear(ctx, w, h);
    const map = fitMapper(w, h, 0, Math.max(10, finite(m.range) * 1.1), 0, Math.max(5, finite(m.height) * 1.3), 28);
    const groundY = map.Y(0);
    ctx.fillStyle = '#dcfce7';
    ctx.fillRect(0, groundY, w, h - groundY);
    if (flag(params, 'trail', true)) {
      line(ctx, m.trail.map(([x, y]) => [map.X(x), map.Y(y)] as [number, number]), COLORS.accent, 2, [5, 4]);
    }
    bob(ctx, map.X(m.x), map.Y(m.y), 9, COLORS.ball);
  },
} satisfies SimModule;
