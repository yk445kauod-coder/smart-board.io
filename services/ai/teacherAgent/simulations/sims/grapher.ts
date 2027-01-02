import type { DrawCtx, Params, Readout, SimModel, SimModule } from '../types';
import { bob, clear, fitMapper, line, text } from '../core/draw';
import { num, COLORS } from './util';

const X0 = -6;
const X1 = 6;

function quad(p: Params): (x: number) => number {
  const a = num(p, 'a', 1);
  const b = num(p, 'b', 0);
  const c = num(p, 'c', 0);
  return (x: number) => a * x * x + b * x + c;
}

function create(p: Params): SimModel {
  const a = num(p, 'a', 1);
  const b = num(p, 'b', 0);
  const c = num(p, 'c', 0);
  const disc = b * b - 4 * a * c;
  const vx = a === 0 ? 0 : -b / (2 * a);
  const vy = a === 0 ? c : c - (b * b) / (4 * a);
  const roots = disc > 0 ? 2 : disc === 0 ? 1 : 0;
  return {
    step() {},
    readouts(): Readout[] {
      return [
        { key: 'vx', label: { ar: 'إحداثي x للرأس', en: 'Vertex x' }, value: vx, digits: 2 },
        { key: 'vy', label: { ar: 'إحداثي y للرأس', en: 'Vertex y' }, value: vy, digits: 2 },
        { key: 'D', label: { ar: 'المميز', en: 'Discriminant' }, value: disc, digits: 2 },
        { key: 'roots', label: { ar: 'عدد الجذور الحقيقية', en: 'Real roots' }, value: roots, digits: 0 },
      ];
    },
  };
}

export default {
  animated: false,
  create,
  draw(d: DrawCtx, _model: SimModel, params: Params) {
    const { ctx, w, h } = d;
    clear(ctx, w, h);
    const f = quad(params);
    const samples: Array<[number, number]> = [];
    let lo = Infinity;
    let hi = -Infinity;
    for (let i = 0; i <= 240; i++) {
      const x = X0 + ((X1 - X0) * i) / 240;
      const y = f(x);
      samples.push([x, y]);
      lo = Math.min(lo, y);
      hi = Math.max(hi, y);
    }
    const yLo = Math.min(-2, lo - 1);
    const yHi = Math.max(2, hi + 1);
    const map = fitMapper(w, h, X0, X1, yLo, yHi, 28);
    ctx.strokeStyle = COLORS.grid;
    ctx.lineWidth = 1;
    for (let gx = X0; gx <= X1; gx++) {
      ctx.beginPath();
      ctx.moveTo(map.X(gx), 0);
      ctx.lineTo(map.X(gx), h);
      ctx.stroke();
    }
    line(ctx, [[map.X(X0), map.Y(0)], [map.X(X1), map.Y(0)]], COLORS.muted, 1.5);
    line(ctx, [[map.X(0), 0], [map.X(0), h]], COLORS.muted, 1.5);
    line(ctx, samples.map(([x, y]) => [map.X(x), map.Y(y)] as [number, number]), COLORS.accent, 3);
    const a = num(params, 'a', 1);
    if (a !== 0) {
      const vx = -num(params, 'b', 0) / (2 * a);
      const vy = f(vx);
      bob(ctx, map.X(vx), map.Y(vy), 6, COLORS.warm);
    }
    text(ctx, 'y', map.X(0) + 8, 14, { size: 13, color: COLORS.muted });
    text(ctx, 'x', w - 12, map.Y(0) - 12, { size: 13, color: COLORS.muted, align: 'right' });
  },
} satisfies SimModule;
