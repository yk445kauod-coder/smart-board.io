import type { Bar, DrawCtx, Params, Readout, SimModel, SimModule } from '../types';
import { clear, line, text } from '../core/draw';
import { flag, num, COLORS } from './util';

interface CircuitValues {
  req: number;
  total: number;
  i1: number;
  i2: number;
  power: number;
}

function solve(p: Params): CircuitValues {
  const V = Math.max(0, num(p, 'voltage', 9));
  const r1 = Math.max(0.1, num(p, 'r1', 10));
  const r2 = Math.max(0.1, num(p, 'r2', 20));
  if (flag(p, 'parallel', false)) {
    const req = (r1 * r2) / (r1 + r2);
    const total = V / req;
    return { req, total, i1: V / r1, i2: V / r2, power: V * total };
  }
  const req = r1 + r2;
  const total = V / req;
  return { req, total, i1: total, i2: total, power: V * total };
}

function create(p: Params): SimModel {
  const v = solve(p);
  return {
    step() {},
    readouts(): Readout[] {
      return [
        { key: 'req', label: { ar: 'المقاومة المكافئة', en: 'Equivalent resistance' }, value: v.req, unit: 'Ω', digits: 1 },
        { key: 'I', label: { ar: 'التيار الكلي', en: 'Total current' }, value: v.total, unit: 'A', digits: 3 },
        { key: 'P', label: { ar: 'القدرة الكهربية', en: 'Electrical power' }, value: v.power, unit: 'W', digits: 2 },
      ];
    },
    bars(): Bar[] {
      const max = Math.max(v.i1, v.i2, 0.01);
      return [
        { key: 'i1', label: { ar: 'تيار 1', en: 'Current 1' }, value: v.i1, max, color: COLORS.warm },
        { key: 'i2', label: { ar: 'تيار 2', en: 'Current 2' }, value: v.i2, max, color: COLORS.accent },
      ];
    },
  };
}

/** Point along the rectangle loop, s in [0,1). */
function loopPoint(x0: number, y0: number, x1: number, y1: number, s: number): [number, number] {
  const W = x1 - x0;
  const H = y1 - y0;
  const per = 2 * (W + H);
  let d = (((s % 1) + 1) % 1) * per;
  if (d < W) return [x0 + d, y0];
  d -= W;
  if (d < H) return [x1, y0 + d];
  d -= H;
  if (d < W) return [x1 - d, y1];
  d -= W;
  return [x0, y1 - d];
}

export default {
  animated: true,
  create,
  draw(d: DrawCtx, _model: SimModel, params: Params, time: number) {
    const { ctx, w, h } = d;
    clear(ctx, w, h);
    const v = solve(params);
    const x0 = w * 0.12;
    const x1 = w * 0.88;
    const y0 = h * 0.22;
    const y1 = h * 0.72;
    ctx.strokeStyle = COLORS.ink;
    ctx.lineWidth = 3;
    ctx.strokeRect(x0, y0, x1 - x0, y1 - y0);
    // Battery on the left wire.
    ctx.fillStyle = COLORS.ink;
    ctx.fillRect(x0 - 6, y0 + (y1 - y0) * 0.4, 3, (y1 - y0) * 0.2);
    ctx.fillRect(x0 - 12, y0 + (y1 - y0) * 0.44, 3, (y1 - y0) * 0.12);
    text(ctx, `${num(params, 'voltage', 9)} V`, x0 - 4, y0 - 18, { size: 14, align: 'left', color: COLORS.ink });
    const resistor = (cx: number, cy: number, label: string, color: string) => {
      ctx.fillStyle = color;
      ctx.fillRect(cx - 34, cy - 12, 68, 24);
      text(ctx, label, cx, cy - 22, { size: 13, align: 'center', color: COLORS.ink });
    };
    const r1 = num(params, 'r1', 10);
    const r2 = num(params, 'r2', 20);
    if (flag(params, 'parallel', false)) {
      const xa = w * 0.38;
      const xb = w * 0.66;
      const ya = y0 + (y1 - y0) * 0.3;
      const yb = y0 + (y1 - y0) * 0.7;
      line(ctx, [[xa, y0], [xa, y1]], COLORS.ink, 3);
      line(ctx, [[xb, y0], [xb, y1]], COLORS.ink, 3);
      line(ctx, [[xa, ya], [xb, ya]], COLORS.ink, 3);
      line(ctx, [[xa, yb], [xb, yb]], COLORS.ink, 3);
      resistor((xa + xb) / 2, ya, `${r1} Ω`, '#fde68a');
      resistor((xa + xb) / 2, yb, `${r2} Ω`, '#bfdbfe');
    } else {
      resistor(w * 0.36, y0, `${r1} Ω`, '#fde68a');
      resistor(w * 0.64, y0, `${r2} Ω`, '#bfdbfe');
      // Cover the wire under the resistors so they read as components.
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(w * 0.36 - 34, y0 - 2, 68, 4);
      ctx.fillRect(w * 0.64 - 34, y0 - 2, 68, 4);
    }
    // Charge carriers move round the loop at a speed proportional to the current.
    const speed = Math.min(0.6, v.total * 0.08);
    for (let i = 0; i < 12; i++) {
      const [cx, cy] = loopPoint(x0, y0, x1, y1, i / 12 + time * speed);
      ctx.beginPath();
      ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = COLORS.accent;
      ctx.fill();
    }
  },
} satisfies SimModule;
