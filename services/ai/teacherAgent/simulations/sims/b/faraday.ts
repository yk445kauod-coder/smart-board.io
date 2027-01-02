import type { DrawCtx, Params, SimModel, SimModule } from '../../types';
import { card, clamp, K, dot, fmt, label, plot, ro, seg } from './kit';
import { num } from '../util';

const SIGMA = 0.01; // m
const AMP = 0.02; // m, how far the magnet swings
const PHI0 = 2e-4; // Wb, peak flux per unit strength

interface FD extends SimModel {
  t: number;
  omega: number;
  N: number;
  s: number;
}

function emfAt(m: { omega: number; N: number; s: number }, t: number): number {
  const z = AMP * Math.sin(m.omega * t);
  const phi = PHI0 * m.s * Math.exp(-(z * z) / (2 * SIGMA * SIGMA));
  // dΦ/dt by the chain rule, then EMF = −N·dΦ/dt.
  const dphiDz = (-z / (SIGMA * SIGMA)) * phi;
  const dzDt = AMP * m.omega * Math.cos(m.omega * t);
  return -m.N * dphiDz * dzDt;
}

function create(p: Params): SimModel {
  const omega = clamp(num(p, 'speed', 2), 0.5, 6);
  const N = clamp(num(p, 'turns', 50), 10, 200);
  const s = clamp(num(p, 'strength', 1), 0.5, 2);
  const m: FD = {
    t: 0,
    omega,
    N,
    s,
    step(dt: number) {
      m.t += dt;
    },
    readouts() {
      const z = AMP * Math.sin(omega * m.t);
      const phi = PHI0 * s * Math.exp(-(z * z) / (2 * SIGMA * SIGMA));
      const emf = emfAt(m, m.t);
      return [
        ro('phi', 'التدفق المغناطيسي الآن', 'Flux now', phi * 1e3, 'mWb', 3),
        ro('emf', 'القوة الدافعة الآن', 'EMF now', emf, 'V', 2),
        ro('peak', 'أكبر قوة دافعة متوقعة', 'Expected peak EMF', N * PHI0 * s * AMP * omega * 2 / (SIGMA * SIGMA) * Math.exp(-0.5), 'V', 2),
        ro('N', 'عدد اللفات', 'Number of turns', N, '', 0),
      ];
    },
  };
  return m;
}

export default {
  animated: true,
  create,
  draw(d: DrawCtx, model: SimModel, params: Params) {
    const m = model as FD;
    const { ctx, w, h } = d;
    const t = (ar: string, en: string) => (d.isAr ? ar : en);
    card(d, t('الحث الكهرومغناطيسي (فاراداي)', 'Electromagnetic induction (Faraday)'));
    const ampEmf = Math.max(0.2, m.N * PHI0 * m.s * AMP * m.omega * 2 / (SIGMA * SIGMA) * Math.exp(-0.5));
    // Coil on the left, magnet oscillating through it.
    const cx = w * 0.22;
    const coilTop = h * 0.3;
    const coilH = h * 0.3;
    for (let k = 0; k < 6; k++) {
      const y = coilTop + (k * coilH) / 5;
      seg(ctx, [[cx - 34, y], [cx + 34, y]], K.amber, 3);
    }
    const mz = AMP * Math.sin(m.omega * m.t);
    const magY = coilTop + coilH / 2 - (mz / AMP) * (coilH * 0.5 + 30);
    ctx.fillStyle = K.red;
    ctx.fillRect(cx - 14, magY - 30, 28, 30);
    ctx.fillStyle = K.blue;
    ctx.fillRect(cx - 14, magY, 28, 30);
    label(ctx, 'N', cx, magY + 15, { size: 12, color: '#ffffff', align: 'center', weight: 700 });
    label(ctx, 'S', cx, magY - 15, { size: 12, color: '#ffffff', align: 'center', weight: 700 });
    // Galvanometer dial on the right.
    const gx = w * 0.72;
    const gy = h * 0.3;
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = K.faint;
    ctx.beginPath();
    ctx.arc(gx, gy + 40, 60, Math.PI, 0);
    ctx.stroke();
    const emfNow = emfAt(m, m.t);
    const dev = clamp(emfNow / ampEmf, -1, 1) * 70;
    const rad = ((dev - 90) * Math.PI) / 180;
    seg(ctx, [[gx, gy + 40], [gx + 55 * Math.cos(rad), gy + 40 + 55 * Math.sin(rad)]], K.red, 3);
    dot(ctx, gx, gy + 40, 4, K.ink);
    label(ctx, t('جلفانومتر', 'Galvanometer'), gx, gy + 58, { size: 11, color: K.sub, align: 'center' });
    // EMF history over the last 6 seconds.
    const win = 6;
    const pl = plot(ctx, [60, h * 0.6, w - 30, h - 74], [Math.max(0, m.t - win), m.t], [-ampEmf * 1.1, ampEmf * 1.1], t('الزمن (ث)', 'Time (s)'), t('القوة الدافعة (V)', 'EMF (V)'));
    const pts: number[][] = [];
    const t0 = Math.max(0, m.t - win);
    for (let i = 0; i <= 240; i++) {
      const tt = t0 + ((m.t - t0) * i) / 240;
      pts.push([pl.X(tt), pl.Y(emfAt(m, tt))]);
    }
    seg(ctx, pts, K.blue, 2.5);
    label(ctx, t(`اللفات ${m.N}  ·  المغناطيس ${fmt(m.s, 1)}×`, `Turns ${m.N}  ·  magnet ${fmt(m.s, 1)}×`), w / 2, h - 16, { size: 12, color: K.sub, align: 'center' });
    void params;
  },
} satisfies SimModule;
