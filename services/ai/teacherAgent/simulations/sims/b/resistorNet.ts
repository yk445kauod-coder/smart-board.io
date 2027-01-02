import type { Bar, DrawCtx, Params, SimModel, SimModule } from '../../types';
import { card, clamp, K, dot, fmt, label, ro, seg } from './kit';
import { flag, num } from '../util';

interface RN extends SimModel {
  ph: number;
  I: number;
  speed: number;
}

function solve(p: Params) {
  const R = [num(p, 'r1', 10), num(p, 'r2', 20), num(p, 'r3', 30)].map((v) => clamp(v, 1, 50));
  const V = clamp(num(p, 'volts', 12), 1, 24);
  const parallel = flag(p, 'parallel', false);
  if (parallel) {
    const Ib = R.map((r) => V / r);
    const Itot = Ib.reduce((a, b) => a + b, 0);
    const Req = 1 / R.reduce((a, r) => a + 1 / r, 0);
    return { R, V, parallel, Req, Ib, Itot };
  }
  const Req = R.reduce((a, b) => a + b, 0);
  const I = V / Req;
  return { R, V, parallel, Req, Ib: [I, I, I], Itot: I };
}

function create(p: Params): SimModel {
  const s = solve(p);
  const m: RN = {
    ph: 0,
    I: s.Itot,
    speed: 0,
    step(dt: number) {
      m.ph = (m.ph + dt * Math.min(1.5, s.Itot * 0.25)) % 1;
    },
    readouts() {
      return [
        ro('Req', 'المقاومة المكافئة', 'Equivalent resistance', s.Req, 'Ω', 2),
        ro('Itot', 'التيار الكلي', 'Total current', s.Itot, 'A', 3),
        ro('P', 'القدرة الكلية', 'Total power', s.V * s.Itot, 'W', 2),
        ro('mode', 'التوصيل (0 توالي، 1 توازي)', 'Wiring (0 series, 1 parallel)', s.parallel ? 1 : 0, '', 0),
      ];
    },
    bars(): Bar[] {
      const mx = Math.max(...s.Ib, 0.001);
      return s.Ib.map((v, i) => ({ key: `i${i + 1}`, label: { ar: `تيار R${i + 1}`, en: `I R${i + 1}` }, value: v, max: mx, color: [K.blue, K.green, K.violet][i] ?? K.blue }));
    },
  };
  return m;
}

export default {
  animated: true,
  create,
  draw(d: DrawCtx, model: SimModel, params: Params) {
    const m = model as RN;
    const s = solve(params);
    const { ctx, w, h } = d;
    const t = (ar: string, en: string) => (d.isAr ? ar : en);
    card(d, t('توصيل المقاومات', 'Resistor wiring'));
    const L = w * 0.15;
    const Rr = w * 0.85;
    const T = h * 0.3;
    const B = h * 0.62;
    const wire = (pts: number[][]) => seg(ctx, pts, K.ink, 2.5);
    const resistorBox = (x: number, y: number, vert: boolean, ohm: number, col: string) => {
      const bw = vert ? 26 : 56;
      const bh = vert ? 46 : 22;
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = col;
      ctx.lineWidth = 2.5;
      ctx.fillRect(x - bw / 2, y - bh / 2, bw, bh);
      ctx.strokeRect(x - bw / 2, y - bh / 2, bw, bh);
      label(ctx, `${fmt(ohm, 0)} Ω`, vert ? x + 30 : x, vert ? y + 4 : y - 16, { size: 11, color: K.sub, align: vert ? (d.isAr ? 'right' : 'left') : 'center' });
    };
    const points: number[][][] = []; // electron tracks
    if (!s.parallel) {
      // Series: one loop around the rectangle.
      const xs = [L, Rr];
      wire([[L, T], [Rr, T], [Rr, B], [L, B], [L, T]]);
      const segLen = (Rr - L) / 4;
      for (let i = 0; i < 3; i++) resistorBox(L + segLen * (i + 1.5), T, false, s.R[i] ?? 0, [K.blue, K.green, K.violet][i] ?? K.blue);
      const track: number[][] = [[L, T], [Rr, T], [Rr, B], [L, B], [L, T]];
      points.push(track);
      void xs;
    } else {
      wire([[L, T], [Rr, T]]);
      wire([[L, B], [Rr, B]]);
      for (let i = 0; i < 3; i++) {
        const x = L + ((i + 0.5) * (Rr - L)) / 3;
        wire([[x, T], [x, B]]);
        resistorBox(x, (T + B) / 2, true, s.R[i] ?? 0, [K.blue, K.green, K.violet][i] ?? K.blue);
        points.push([[x, T], [x, B]]);
      }
    }
    // Battery on the left.
    seg(ctx, [[L - 10, (T + B) / 2 - 12], [L - 10, (T + B) / 2 + 12]], K.ink, 3);
    seg(ctx, [[L - 20, (T + B) / 2 - 20], [L - 20, (T + B) / 2 + 20]], K.ink, 5);
    label(ctx, `${fmt(s.V, 0)} V`, L - 34, (T + B) / 2 + 4, { size: 12, color: K.ink, align: d.isAr ? 'left' : 'right', weight: 700 });
    // Electrons drift along tracks (their speed follows the total current).
    for (const tr of points) {
      const len = tr.reduce((acc, p, i) => (i === 0 ? 0 : acc + Math.hypot((p[0] ?? 0) - (tr[i - 1]?.[0] ?? 0), (p[1] ?? 0) - (tr[i - 1]?.[1] ?? 0))), 0);
      for (let k = 0; k < 6; k++) {
        const target = ((m.ph + k / 6) % 1) * len;
        let acc = 0;
        for (let i = 1; i < tr.length; i++) {
          const a = tr[i - 1]!;
          const b = tr[i]!;
          const sl = Math.hypot(b[0]! - a[0]!, b[1]! - a[1]!);
          if (acc + sl >= target) {
            const f = sl ? (target - acc) / sl : 0;
            dot(ctx, a[0]! + (b[0]! - a[0]!) * f, a[1]! + (b[1]! - a[1]!) * f, 3.5, K.amber);
            break;
          }
          acc += sl;
        }
      }
    }
    label(ctx, t('الإلكترونات تتحرك من القطب السالب', 'Electrons drift away from the negative terminal'), w / 2, h - 34, { size: 12, color: K.sub, align: 'center' });
    label(ctx, s.parallel ? t('توازي: التيار ينقسم بين الفروع', 'Parallel: current splits between branches') : t('توالي: التيار واحد في كل المقاومات', 'Series: one current flows through every resistor'), w / 2, h - 14, { size: 12, color: K.sub, align: 'center' });
    void m;
  },
} satisfies SimModule;
