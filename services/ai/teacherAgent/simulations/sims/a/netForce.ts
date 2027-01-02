import type { DrawCtx, Params, Readout, SimModel } from '../../types';
import { integrate } from '../../core/integrate';
import { line } from '../../core/draw';
import { num } from '../util';
import { BLUE, GREEN, MUTED, ORANGE, L, blockSq, clamp, ground, label, paper, vec } from './kit';

interface NetModel extends SimModel {
  x: number;
  v: number;
  mass: number;
  fx: number;
  fy: number;
}

function forces(p: Params) {
  const f1 = clamp(num(p, 'f1', 40), 0, 100);
  const f2 = clamp(num(p, 'f2', 30), 0, 100);
  const a1 = (num(p, 'a1', 0) * Math.PI) / 180;
  const a2 = (num(p, 'a2', 120) * Math.PI) / 180;
  const f1x = f1 * Math.cos(a1);
  const f1y = f1 * Math.sin(a1);
  const f2x = f2 * Math.cos(a2);
  const f2y = f2 * Math.sin(a2);
  return { f1x, f1y, f2x, f2y, fx: f1x + f2x, fy: f1y + f2y };
}

function create(p: Params): SimModel {
  const f = forces(p);
  const m: NetModel = {
    x: 0,
    v: 0,
    mass: Math.max(0.5, num(p, 'mass', 5)),
    fx: f.fx,
    fy: f.fy,
    step(dt: number) {
      const a = m.fx / m.mass;
      const s = integrate(0, [m.x, m.v], dt, dt, (_t, y) => [y[1] ?? 0, a]);
      m.x = s[0] ?? 0;
      m.v = s[1] ?? 0;
    },
    readouts(): Readout[] {
      return [
        { key: 'R', label: { ar: 'القوة المحصلة', en: 'Net force' }, value: Math.hypot(m.fx, m.fy), unit: 'N', digits: 1 },
        { key: 'dir', label: { ar: 'اتجاه المحصلة', en: 'Net force direction' }, value: (Math.atan2(m.fy, m.fx) * 180) / Math.PI, unit: '°', digits: 0 },
        { key: 'a', label: { ar: 'التسارع الأفقي', en: 'Horizontal acceleration' }, value: m.fx / m.mass, unit: 'm/s²', digits: 2 },
        { key: 'v', label: { ar: 'السرعة', en: 'Speed' }, value: m.v, unit: 'm/s', digits: 2 },
        { key: 'fy', label: { ar: 'المركبة الرأسية (يتحملها السطح)', en: 'Vertical part (taken by surface)' }, value: m.fy, unit: 'N', digits: 1 },
      ];
    },
  };
  return m;
}

export default {
  animated: true,
  create,
  draw(d: DrawCtx, model: SimModel, params: Params) {
    const m = model as NetModel;
    const { ctx, w, h, isAr } = d;
    paper(ctx, w, h);
    const f = forces(params);
    const sc = Math.min(w * 0.2, h * 0.3) / 100;
    const cx = w * 0.24;
    const cy = h * 0.4;
    label(ctx, L(isAr, 'جمع المتجهات', 'Adding vectors'), 14, 16, { size: 13, color: MUTED });
    line(ctx, [[cx - 100 * sc - 8, cy], [cx + 100 * sc + 8, cy]], '#cbd5e1', 1, [4, 4]);
    line(ctx, [[cx, cy - 100 * sc - 8], [cx, cy + 100 * sc + 8]], '#cbd5e1', 1, [4, 4]);
    vec(ctx, cx, cy, f.f1x * sc, -f.f1y * sc, BLUE, 'F1');
    vec(ctx, cx + f.f1x * sc, cy - f.f1y * sc, f.f2x * sc, -f.f2y * sc, GREEN, 'F2');
    vec(ctx, cx, cy, f.fx * sc, -f.fy * sc, ORANGE, 'R');
    label(ctx, L(isAr, 'المحصلة تحدد التسارع', 'The net force sets the acceleration'), w - 14, 16, { size: 12, color: MUTED, align: 'right' });
    const gy = h * 0.8;
    const x0 = w * 0.06;
    const x1 = w * 0.94;
    ground(ctx, x0, x1, gy);
    const pos = ((m.x % 10) + 10) % 10;
    const bx = x0 + 26 + (pos / 10) * (x1 - x0 - 52);
    blockSq(ctx, bx, gy - 24, 44, BLUE, 'm');
    vec(ctx, bx, gy - 60, f.fx * sc, 0, ORANGE, 'ΣFx');
    label(ctx, L(isAr, 'المسار الأفقي (10 م)', 'Horizontal track (10 m)'), w / 2, gy + 24, { size: 12, color: MUTED, align: 'center' });
  },
};
