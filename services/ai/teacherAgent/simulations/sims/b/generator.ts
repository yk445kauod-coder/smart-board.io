import type { DrawCtx, Params, SimModel, SimModule } from '../../types';
import { card, clamp, K, dot, fmt, label, plot, ro, seg } from './kit';
import { num } from '../util';

const AREA = 0.01; // m²

interface GN extends SimModel {
  t: number;
  omega: number;
  N: number;
  B: number;
}

function emf(m: { omega: number; N: number; B: number }, t: number) {
  return m.N * m.B * AREA * m.omega * Math.sin(m.omega * t);
}

function create(p: Params): SimModel {
  const omega = clamp(num(p, 'omega', 6), 1, 20);
  const N = clamp(num(p, 'turns', 100), 10, 200);
  const B = clamp(num(p, 'field', 0.5), 0.1, 1);
  const m: GN = {
    t: 0,
    omega,
    N,
    B,
    step(dt: number) {
      m.t += dt;
    },
    readouts() {
      const peak = N * B * AREA * omega;
      return [
        ro('peak', 'القوة الدافعة القصوى', 'Peak EMF', peak, 'V', 2),
        ro('now', 'القوة الدافعة الآن', 'EMF now', emf(m, m.t), 'V', 2),
        ro('f', 'التردد', 'Frequency', omega / (2 * Math.PI), 'Hz', 2),
        ro('angle', 'زاوية الملف', 'Coil angle', ((omega * m.t) % (2 * Math.PI)) * 180 / Math.PI, '°', 0),
      ];
    },
  };
  return m;
}

export default {
  animated: true,
  create,
  draw(d: DrawCtx, model: SimModel) {
    const m = model as GN;
    const { ctx, w, h } = d;
    const t = (ar: string, en: string) => (d.isAr ? ar : en);
    card(d, t('المولد الكهربي (3D تقريبي)', 'Electric generator (3D-ish view)'));
    // Simple perspective projection of the rotating coil. Field points left to right (x).
    const cx = w * 0.36;
    const cy = h * 0.46;
    const scale = Math.min(w, h) * 0.17;
    const th = m.omega * m.t;
    const proj = (x: number, y: number, z: number): [number, number] => {
      // Viewer looks from the front and slightly above.
      const cam = 4;
      const depth = cam - z * 0.3;
      const k = 3 / depth;
      return [cx + x * scale * k, cy - y * scale * k + z * scale * 0.15];
    };
    // Magnet poles on the left and right.
    ctx.fillStyle = K.red;
    ctx.fillRect(cx - scale * 1.9, cy - scale * 0.7, scale * 0.45, scale * 1.4);
    ctx.fillStyle = K.blue;
    ctx.fillRect(cx + scale * 1.45, cy - scale * 0.7, scale * 0.45, scale * 1.4);
    label(ctx, 'N', cx - scale * 1.68, cy + 5, { size: 14, color: '#ffffff', align: 'center', weight: 700 });
    label(ctx, 'S', cx + scale * 1.68, cy + 5, { size: 14, color: '#ffffff', align: 'center', weight: 700 });
    // Field arrows (left to right).
    for (let k = -1; k <= 1; k++) seg(ctx, [[cx - scale * 1.2, cy + k * scale * 0.4], [cx + scale * 1.2, cy + k * scale * 0.4]], K.amber, 1.5, [6, 5]);
    // Coil corners: the loop turns about the vertical axis.
    const corner = (s: number, yy: number): [number, number] => {
      const x = s * Math.cos(th);
      const z = s * Math.sin(th);
      return proj(x, yy, z);
    };
    const c1 = corner(0.5, 0.45);
    const c2 = corner(-0.5, 0.45);
    const c3 = corner(-0.5, -0.45);
    const c4 = corner(0.5, -0.45);
    seg(ctx, [c1, c2, c3, c4, c1], K.blue, 3.5);
    // Axle and slip rings.
    seg(ctx, [proj(0, 0.8, 0), proj(0, -0.8, 0)], K.ink, 2, [4, 3]);
    dot(ctx, proj(0, 0.8, 0)[0], proj(0, 0.8, 0)[1], 5, K.ink);
    // Graph of the EMF over two periods.
    const period = (2 * Math.PI) / m.omega;
    const peak = m.N * m.B * AREA * m.omega;
    const pl = plot(ctx, [w * 0.58, h * 0.24, w - 26, h - 70], [m.t - period, m.t + 0.001], [-peak * 1.1 || -1, peak * 1.1 || 1], t('الزمن (ث)', 'Time (s)'), t('القوة الدافعة (V)', 'EMF (V)'));
    const pts: number[][] = [];
    for (let i = 0; i <= 200; i++) {
      const tt = m.t - period + (period * i) / 200;
      pts.push([pl.X(tt), pl.Y(emf(m, tt))]);
    }
    seg(ctx, pts, K.violet, 2.5);
    label(ctx, t(`ملف ${m.N} لفة  ·  B = ${fmt(m.B, 2)} T`, `Coil ${m.N} turns  ·  B = ${fmt(m.B, 2)} T`), w / 2, h - 18, { size: 12, color: K.sub, align: 'center' });
  },
} satisfies SimModule;
