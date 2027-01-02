import type { DrawCtx, Params, SimModel, SimModule } from '../../types';
import { card, cardLayout, clamp, K, ro, pick, plotIn, seg } from './kit';
import { num } from '../util';

const R = 8.314e-3; // kJ/(mol K)

/** Share of molecules per 1 kJ/mol energy bin, for a given temperature. */
function dist(T: number): number[] {
  const kT = R * T;
  const g: number[] = [];
  for (let e = 0; e <= 300; e += 1) g.push(Math.sqrt(e) * Math.exp(-e / kT));
  const sum = g.reduce((a, b) => a + b, 0) || 1;
  return g.map((x) => x / sum);
}

function aboveShare(T: number, Ea: number): number {
  const f = dist(T);
  return f.reduce((a, x, e) => (e >= Ea ? a + x : a), 0);
}

function read(p: Params) {
  return { T: clamp(num(p, 'temp', 300), 200, 800), Ea: clamp(num(p, 'ea', 50), 0, 100) };
}

function create(p: Params): SimModel {
  const v = read(p);
  return {
    step() {
      /* static: nothing moves */
    },
    readouts() {
      return [
        ro('above', 'جزيئات طاقتها أكبر من Ea', 'Molecules with energy above Ea', aboveShare(v.T, v.Ea) * 100, '%', 1),
        ro('Ea', 'طاقة التنشيط', 'Activation energy', v.Ea, 'kJ/mol', 0),
        ro('peak', 'أكثر طاقة شيوعا (تقريبا)', 'Most common energy (approx.)', (R * v.T) / 2, 'kJ/mol', 1),
      ];
    },
  };
}

export default {
  animated: false,
  create,
  draw(d: DrawCtx, _model: SimModel, params: Params) {
    const { ctx, w, h } = d;
    const t = pick(d);
    const v = read(params);
    card(d, t('توزيع ماكسويل-بولتزمان وطاقة التنشيط', 'Maxwell-Boltzmann and activation energy'));
    const L = cardLayout(d);
    const f = dist(v.T);
    const peak = Math.max(...f, 1e-9);
    const pl = plotIn(L, [56, 70, w - 26, h - 80], [0, 150], [0, 100], t('الطاقة (kJ/mol)', 'Energy (kJ/mol)'), t('نسبة الجزيئات', 'Share of molecules'));
    const yOf = (i: number) => pl.Y(Math.min(100, ((f[i] ?? 0) / peak) * 100));
    const curve: number[][] = [];
    for (let e = 0; e <= 150; e++) curve.push([pl.X(e), yOf(e)]);
    const shade: number[][] = [[pl.X(v.Ea), pl.Y(0)]];
    for (let e = Math.ceil(v.Ea); e <= 150; e++) shade.push([pl.X(e), yOf(e)]);
    shade.push([pl.X(150), pl.Y(0)]);
    ctx.save();
    ctx.beginPath();
    shade.forEach((p, i) => (i === 0 ? ctx.moveTo(p[0] ?? 0, p[1] ?? 0) : ctx.lineTo(p[0] ?? 0, p[1] ?? 0)));
    ctx.closePath();
    ctx.fillStyle = 'rgba(220,38,38,0.25)';
    ctx.fill();
    ctx.restore();
    seg(ctx, curve, K.blue, 2.5);
    seg(ctx, [[pl.X(v.Ea), pl.Y(0)], [pl.X(v.Ea), pl.Y(100)]], K.red, 1.5, [5, 4]);
    L.text(`Ea = ${v.Ea.toFixed(0)} kJ/mol`, pl.X(v.Ea) + 6, pl.Y(94), { fixed: true, size: 12, color: K.red });
    const above = (aboveShare(v.T, v.Ea) * 100).toFixed(1);
    L.text(t(`T = ${v.T.toFixed(0)} K  ·  فوق Ea: ${above}%`, `T = ${v.T.toFixed(0)} K  ·  above Ea: ${above}%`), w / 2, h - 18, { align: 'center', size: 12, color: K.sub, maxW: w - 32 });
  },
} satisfies SimModule;
