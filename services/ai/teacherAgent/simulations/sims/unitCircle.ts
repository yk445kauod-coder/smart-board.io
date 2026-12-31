import type { DrawCtx, Params, Readout, SimModel, SimModule } from '../types';
import { arrow, bob, clear, fitMapper, line, text } from '../core/draw';
import { num, COLORS } from './util';

function create(p: Params): SimModel {
  const deg = num(p, 'angle', 45);
  const th = (deg * Math.PI) / 180;
  const cos = Math.cos(th);
  const sin = Math.sin(th);
  const tan = Math.abs(cos) < 1e-9 ? 0 : sin / cos;
  return {
    step() {},
    readouts(): Readout[] {
      return [
        { key: 'deg', label: { ar: 'الزاوية', en: 'Angle' }, value: deg, unit: '°', digits: 0 },
        { key: 'sin', label: { ar: 'جيب الزاوية', en: 'Sine' }, value: sin, digits: 3 },
        { key: 'cos', label: { ar: 'جيب التمام', en: 'Cosine' }, value: cos, digits: 3 },
        { key: 'tan', label: { ar: 'الظل', en: 'Tangent' }, value: tan, digits: 3 },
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
    const th = (num(params, 'angle', 45) * Math.PI) / 180;
    const map = fitMapper(w, h, -1.35, 1.35, -1.35, 1.35, 24);
    const cx = map.X(0);
    const cy = map.Y(0);
    ctx.beginPath();
    ctx.arc(cx, cy, map.scale, 0, Math.PI * 2);
    ctx.strokeStyle = COLORS.ink;
    ctx.lineWidth = 2;
    ctx.stroke();
    line(ctx, [[map.X(-1.3), cy], [map.X(1.3), cy]], COLORS.grid, 1.5);
    line(ctx, [[cx, map.Y(-1.3)], [cx, map.Y(1.3)]], COLORS.grid, 1.5);
    const px = map.X(Math.cos(th));
    const py = map.Y(Math.sin(th));
    // Horizontal (cosine) and vertical (sine) projections.
    line(ctx, [[px, py], [px, cy]], COLORS.warm, 2, [5, 4]);
    line(ctx, [[px, py], [cx, py]], COLORS.accent, 2, [5, 4]);
    arrow(ctx, cx, cy, px, py, COLORS.ink, 2.5);
    bob(ctx, px, py, 6, COLORS.ball);
    text(ctx, 'cos', (cx + px) / 2, cy + 16, { size: 13, align: 'center', color: COLORS.warm });
    text(ctx, 'sin', px + 18, (cy + py) / 2, { size: 13, color: COLORS.accent });
  },
} satisfies SimModule;
