import type { DrawCtx, Params, SimModel, SimModule } from '../../types';
import { card, clamp, K, dot, fmt, label, ro, seg, iso } from './kit';
import { flag, num } from '../util';

type V3 = [number, number, number];
const TRAIL = 500;

interface CB extends SimModel {
  t: number;
  B: number;
  q: number;
  r: number;
  pitch: number;
  pos: V3;
  vel: V3;
  trail: V3[];
}

function accel(vel: V3, B: number, q: number): V3 {
  // a = q (v × B) with B along +z (the helix axis is z).
  return [q * vel[1] * B, -q * vel[0] * B, 0];
}

function create(p: Params): SimModel {
  const B = clamp(num(p, 'B', 1), 0.2, 2);
  const speed = clamp(num(p, 'speed', 4), 1, 10);
  const vz = clamp(num(p, 'vz', 1), 0, 4);
  const q = flag(p, 'positive', true) ? 1 : -1;
  const m: CB = {
    t: 0,
    B,
    q,
    r: speed / B,
    pitch: 2 * Math.PI * vz / B,
    pos: [0, 0, 0],
    vel: [speed, 0, vz],
    trail: [],
    step(dt: number) {
      // RK4 on position and velocity, fixed step.
      const f = (p0: V3, v0: V3): [V3, V3] => [v0, accel(v0, B, q)];
      const add = (a: V3, b: V3, s: number): V3 => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
      const [k1p, k1v] = f(m.pos, m.vel);
      const [k2p, k2v] = f(add(m.pos, k1p, dt / 2), add(m.vel, k1v, dt / 2));
      const [k3p, k3v] = f(add(m.pos, k2p, dt / 2), add(m.vel, k2v, dt / 2));
      const [k4p, k4v] = f(add(m.pos, k3p, dt), add(m.vel, k3v, dt));
      m.pos = [
        m.pos[0] + (dt / 6) * (k1p[0] + 2 * k2p[0] + 2 * k3p[0] + k4p[0]),
        m.pos[1] + (dt / 6) * (k1p[1] + 2 * k2p[1] + 2 * k3p[1] + k4p[1]),
        m.pos[2] + (dt / 6) * (k1p[2] + 2 * k2p[2] + 2 * k3p[2] + k4p[2]),
      ];
      m.vel = [
        m.vel[0] + (dt / 6) * (k1v[0] + 2 * k2v[0] + 2 * k3v[0] + k4v[0]),
        m.vel[1] + (dt / 6) * (k1v[1] + 2 * k2v[1] + 2 * k3v[1] + k4v[1]),
        m.vel[2] + (dt / 6) * (k1v[2] + 2 * k2v[2] + 2 * k3v[2] + k4v[2]),
      ];
      m.t += dt;
      m.trail.push([...m.pos] as V3);
      if (m.trail.length > TRAIL) m.trail.shift();
    },
    readouts() {
      const vp = Math.hypot(m.vel[0], m.vel[1]);
      return [
        ro('r', 'نصف قطر الدائرة', 'Circle radius r = m·v⊥ ÷ (qB)', speed / B, 'm', 2),
        ro('pitch', 'خطوة الحلزون', 'Helix pitch', m.pitch, 'm', 2),
        ro('w', 'التردد الزاوي qB/m', 'Angular frequency qB/m', B, 'rad/s', 2),
        ro('v', 'السرعة الكلية', 'Total speed', Math.hypot(vp, m.vel[2]), 'm/s', 2),
      ];
    },
  };
  return m;
}

export default {
  animated: true,
  create,
  draw(d: DrawCtx, model: SimModel) {
    const m = model as CB;
    const { ctx, w, h } = d;
    const t = (ar: string, en: string) => (d.isAr ? ar : en);
    card(d, t('شحنة تتحرك في مجال مغناطيسي (3D تقريبي)', 'A charge in a magnetic field (3D-ish view)'));
    const extent = Math.max(m.r * 1.3, 2);
    const s = Math.min(w, h) * 0.34 / extent;
    const cx = w * 0.5;
    const cy = h * 0.58;
    // Isometric view: the helix axis (B) is drawn vertically.
    const P = (p: V3): [number, number] => iso([p[0], p[2], p[1]], cx, cy, s);
    // Field axis with arrows.
    const top = P([0, extent * 0.9, 0]);
    const bot = P([0, -extent * 0.9, 0]);
    seg(ctx, [bot, top], K.amber, 2.5);
    label(ctx, 'B', top[0] + 14, top[1] + 4, { size: 14, color: K.amber, align: 'left', weight: 700 });
    // Trail.
    const tr = m.trail.map((p) => P(p));
    if (tr.length > 1) seg(ctx, tr, m.q > 0 ? K.red : K.blue, 2.5);
    // Charge.
    const cp = P(m.pos);
    dot(ctx, cp[0], cp[1], 7, m.q > 0 ? K.red : K.blue, '#ffffff');
    label(ctx, m.q > 0 ? '+' : '−', cp[0], cp[1] + 4, { size: 11, color: '#ffffff', align: 'center', weight: 700 });
    label(ctx, t(`الشحنة ${m.q > 0 ? 'موجبة' : 'سالبة'}`, `Charge is ${m.q > 0 ? 'positive' : 'negative'}`), w / 2, h - 34, { size: 12, color: K.sub, align: 'center' });
    label(ctx, t(`المسار حلزوني، نصف القطر ${fmt(m.r, 2)} م`, `Helix path, radius ${fmt(m.r, 2)} m`), w / 2, h - 16, { size: 12, color: K.sub, align: 'center' });
  },
} satisfies SimModule;
