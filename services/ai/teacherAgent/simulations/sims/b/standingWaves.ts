import type { DrawCtx, Params, SimModel, SimModule } from '../../types';
import { card, clamp, K, dot, label, ro, seg } from './kit';
import { num } from '../util';

const L = 1;

interface SV extends SimModel {
  t: number;
  n: number;
  f: number;
  omega: number;
}

function create(p: Params): SimModel {
  const n = Math.round(clamp(num(p, 'harmonic', 2), 1, 6));
  const v = clamp(num(p, 'speed', 10), 1, 20);
  const f = (n * v) / (2 * L);
  const m: SV = {
    t: 0,
    n,
    f,
    omega: 2 * Math.PI * f,
    step(dt: number) {
      m.t += dt;
    },
    readouts() {
      return [
        ro('n', 'رقم التوافقية', 'Harmonic', m.n, '', 0),
        ro('f', 'التردد', 'Frequency', m.f, 'Hz', 1),
        ro('lambda', 'الطول الموجي', 'Wavelength', (2 * L) / m.n, 'm', 2),
        ro('nodes', 'عدد العقد', 'Nodes (incl. ends)', m.n + 1, '', 0),
        ro('antinodes', 'عدد البطون', 'Antinodes', m.n, '', 0),
      ];
    },
  };
  return m;
}

export default {
  animated: true,
  create,
  draw(d: DrawCtx, model: SimModel) {
    const m = model as SV;
    const { ctx, w, h } = d;
    const t = (ar: string, en: string) => (d.isAr ? ar : en);
    card(d, t('الموجات الواقفة في وتر', 'Standing waves on a string'));
    const x0 = 90;
    const x1 = w - 90;
    const cy = h * 0.48;
    const A = h * 0.2;
    const px = (x: number) => x0 + (x / L) * (x1 - x0);
    const phase = Math.cos(m.omega * m.t);
    // Envelope (dashed) and the instantaneous string shape.
    const env: number[][] = [];
    const shape: number[][] = [];
    for (let i = 0; i <= 120; i++) {
      const x = (i / 120) * L;
      const s = Math.sin((m.n * Math.PI * x) / L);
      env.push([px(x), cy - A * Math.abs(s)]);
      shape.push([px(x), cy - A * s * phase]);
    }
    seg(ctx, [[x0, cy], [x1, cy]], K.grid, 1);
    seg(ctx, env, K.faint, 1.5, [5, 5]);
    seg(ctx, env.map((p) => [p[0] ?? 0, 2 * cy - (p[1] ?? 0)]), K.faint, 1.5, [5, 5]);
    seg(ctx, shape, K.blue, 4);
    // Nodes and antinodes.
    for (let k = 0; k <= m.n; k++) dot(ctx, px((k * L) / m.n), cy, 5, K.red, '#ffffff');
    for (let k = 0; k < m.n; k++) dot(ctx, px(((2 * k + 1) * L) / (2 * m.n)), cy - A, 5, K.green, '#ffffff');
    // Fixed ends.
    seg(ctx, [[x0, cy - A * 0.6], [x0, cy + A * 0.6]], K.ink, 4);
    seg(ctx, [[x1, cy - A * 0.6], [x1, cy + A * 0.6]], K.ink, 4);
    label(ctx, t('عقدة: نقطة ثابتة', 'Node: stays still'), d.isAr ? w - 40 : 40, h - 60, { size: 12, color: K.red, align: d.isAr ? 'right' : 'left' });
    label(ctx, t('بطن: أكبر اهتزاز', 'Antinode: largest swing'), d.isAr ? w - 40 : 40, h - 38, { size: 12, color: K.green, align: d.isAr ? 'right' : 'left' });
    label(ctx, t(`n = ${m.n}`, `n = ${m.n}`), w / 2, h - 60, { size: 14, weight: 700, align: 'center' });
  },
} satisfies SimModule;
