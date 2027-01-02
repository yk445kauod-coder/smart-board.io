import type { Bar, DrawCtx, Params, SimModel, SimModule } from '../../types';
import { card, clamp, K, fmt, label, plot, ro, seg } from './kit';
import { flag, num } from '../util';

function create(p: Params): SimModel {
  const a1 = clamp(num(p, 'angle1', 0), 0, 180);
  const a2 = clamp(num(p, 'angle2', 45), 0, 180);
  const I0 = clamp(num(p, 'intensity', 100), 10, 100);
  const unpol = flag(p, 'unpolarized', true);
  const I1 = unpol ? I0 / 2 : I0;
  const r = (a2 - a1) * Math.PI / 180;
  const I2 = I1 * Math.cos(r) ** 2;
  return {
    step() {
      // Static diagram.
    },
    readouts() {
      return [
        ro('I1', 'الشدة بعد المستقطب الأول', 'Intensity after first polarizer', I1, '%', 1),
        ro('I2', 'الشدة بعد المستقطب الثاني', 'Intensity after second polarizer', I2, '%', 1),
        ro('ratio', 'النسبة I₂ ÷ I₀', 'Ratio I₂ ÷ I₀', I2 / I0, '', 3),
        ro('dtheta', 'الفرق بين الاتجاهين', 'Angle between axes', Math.abs(a2 - a1), '°', 1),
      ];
    },
    bars(): Bar[] {
      return [
        { key: 'I0', label: { ar: 'الأصلية', en: 'Original' }, value: I0, max: 100, color: K.amber },
        { key: 'I2', label: { ar: 'الخارجة', en: 'Transmitted' }, value: I2, max: 100, color: K.blue },
      ];
    },
  };
}

export default {
  animated: false,
  create,
  draw(d: DrawCtx, _model: SimModel, params: Params) {
    const a1 = clamp(num(params, 'angle1', 0), 0, 180);
    const a2 = clamp(num(params, 'angle2', 45), 0, 180);
    const I0 = clamp(num(params, 'intensity', 100), 10, 100);
    const unpol = flag(params, 'unpolarized', true);
    const I1 = unpol ? I0 / 2 : I0;
    const { ctx, w, h } = d;
    const t = (ar: string, en: string) => (d.isAr ? ar : en);
    card(d, t('قانون مالوس للاستقطاب', "Malus's law for polarization"));
    // Top: two polarizer discs with axis lines, and the light beam between them.
    const cy = h * 0.3;
    const R = Math.min(w * 0.11, h * 0.12);
    const xs = [w * 0.27, w * 0.73];
    const angles = [a1, a2];
    xs.forEach((x, i) => {
      ctx.fillStyle = 'rgba(226,232,240,0.9)';
      ctx.beginPath();
      ctx.arc(x, cy, R, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = K.sub;
      ctx.lineWidth = 2;
      ctx.stroke();
      const th = ((angles[i] ?? 0) * Math.PI) / 180;
      seg(ctx, [[x - R * Math.cos(th), cy + R * Math.sin(th)], [x + R * Math.cos(th), cy - R * Math.sin(th)]], i === 0 ? K.amber : K.blue, 4);
      label(ctx, i === 0 ? t('المستقطب 1', 'Polarizer 1') : t('المحلل 2', 'Analyzer 2'), x, cy + R + 18, { size: 12, color: K.sub, align: 'center', weight: 700 });
      label(ctx, `${fmt(angles[i] ?? 0, 0)}°`, x, cy - R - 10, { size: 12, color: K.sub, align: 'center' });
    });
    seg(ctx, [[20, cy], [w * 0.27 - R - 8, cy]], K.amber, 3 + 3 * (I0 / 100));
    seg(ctx, [[w * 0.27 + R + 8, cy], [w * 0.73 - R - 8, cy]], K.blue, 3 + 3 * (I1 * Math.cos(((a2 - a1) * Math.PI) / 180) ** 2 / 100));
    // Bottom: intensity against analyzer angle.
    const pl = plot(ctx, [70, h * 0.56, w - 34, h - 80], [0, 180], [0, 100], t('زاوية المحلل (°)', 'Analyzer angle (°)'), t('الشدة (%)', 'Intensity (%)'));
    const pts: number[][] = [];
    for (let i = 0; i <= 180; i += 2) {
      const r = ((i - a1) * Math.PI) / 180;
      pts.push([pl.X(i), pl.Y(I1 * Math.cos(r) ** 2)]);
    }
    seg(ctx, pts, K.blue, 2.5);
    const cur = I1 * Math.cos(((a2 - a1) * Math.PI) / 180) ** 2;
    ctx.fillStyle = K.red;
    ctx.beginPath();
    ctx.arc(pl.X(a2), pl.Y(cur), 5, 0, Math.PI * 2);
    ctx.fill();
  },
} satisfies SimModule;
