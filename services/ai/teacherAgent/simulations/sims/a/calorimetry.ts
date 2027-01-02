import { fitLabel } from './layout';
import type { DrawCtx, Params, Readout, SimModel, SimModule } from '../../types';
import { num } from '../util';
import { BLUE, ORANGE, L, R, clamp, label, paper, rect } from './kit';

interface CA extends SimModel {
  m1: number;
  T1: number;
  m2: number;
  T2: number;
  C: number;
  tf: number;
  frac: number;
  t: number;
}

const C_WATER = 4186;

function create(p: Params): SimModel {
  const s: CA = {
    m1: clamp(num(p, 'hotMass', 0.2), 0.05, 1),
    T1: clamp(num(p, 'hotTemp', 80), 40, 100),
    m2: clamp(num(p, 'coldMass', 0.3), 0.05, 1),
    T2: clamp(num(p, 'coldTemp', 20), 0, 40),
    C: clamp(num(p, 'cupHeat', 200), 0, 1000),
    tf: 0,
    frac: 0,
    t: 0,
    step(dt: number) {
      s.t += dt;
      s.frac = Math.min(1, s.frac + dt * 0.5);
    },
    readouts(): Readout[] {
      const tf = (s.m1 * C_WATER * s.T1 + s.m2 * C_WATER * s.T2 + s.C * s.T2) / (s.m1 * C_WATER + s.m2 * C_WATER + s.C);
      return [
        R('tf', 'درجة الحرارة النهائية', 'Final temperature', tf, '°C', 1),
        R('qh', 'الحرارة المفقودة من الماء الساخن', 'Heat lost by hot water', s.m1 * C_WATER * (s.T1 - tf), 'J', 0),
        R('qc', 'الحرارة المكتسبة بالماء البارد', 'Heat gained by cold water', s.m2 * C_WATER * (tf - s.T2), 'J', 0),
        R('qcup', 'الحرارة المكتسبة بالكوب', 'Heat gained by the cup', s.C * (tf - s.T2), 'J', 0),
      ];
    },
  };
  s.tf = 0;
  return s;
}

export default {
  animated: true,
  create,
  draw(d: DrawCtx, model: SimModel, params: Params) {
    const m = model as CA;
    const { ctx, w, h, isAr } = d;
    paper(ctx, w, h);
    const T1 = clamp(num(params, 'hotTemp', 80), 40, 100);
    const T2 = clamp(num(params, 'coldTemp', 20), 0, 40);
    const m1 = clamp(num(params, 'hotMass', 0.2), 0.05, 1);
    const m2 = clamp(num(params, 'coldMass', 0.3), 0.05, 1);
    const C = clamp(num(params, 'cupHeat', 200), 0, 1000);
    const tf = (m1 * C_WATER * T1 + m2 * C_WATER * T2 + C * T2) / (m1 * C_WATER + m2 * C_WATER + C);
    const bw = w * 0.16;
    const bh = h * 0.55;
    const base = h * 0.8;
    const items = [
      { x: w * 0.12, name: L(isAr, 'ماء ساخن', 'Hot water'), t: T1 + (tf - T1) * m.frac, col: ORANGE },
      { x: w * 0.42, name: L(isAr, 'ماء بارد', 'Cold water'), t: T2 + (tf - T2) * m.frac, col: BLUE },
      { x: w * 0.72, name: L(isAr, 'الخليط', 'Mixture'), t: tf * m.frac + (T2 + (T1 - T2) / 2) * (1 - m.frac), col: '#16a34a' },
    ];
    items.forEach((it) => {
      const hh = (bh * Math.max(0, it.t)) / 100;
      rect(ctx, it.x, base - bh, bw, bh, 4, '#f1f5f9', '#94a3b8');
      rect(ctx, it.x, base - hh, bw, hh, 4, it.col);
      label(ctx, `${it.t.toFixed(1)}°C`, it.x + bw / 2, base - hh - 12, { size: 12, align: 'center', color: '#0f172a' });
      label(ctx, it.name, it.x + bw / 2, base + 16, { size: 12, align: 'center', color: '#334155' });
    });
    fitLabel(ctx, L(isAr, 'درجة الحرارة (°م)', 'Temperature (°C)'), 8, w * 0.45, h * 0.14, { size: 12, align: 'left', color: '#475569' });
    label(ctx, L(isAr, 'الحرارة المفقودة = الحرارة المكتسبة', 'Heat lost equals heat gained'), w / 2, h - 14, { size: 12, align: 'center', color: '#64748b' });
  },
};
