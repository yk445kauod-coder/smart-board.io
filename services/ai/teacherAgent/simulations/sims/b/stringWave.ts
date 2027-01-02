import type { Bar, DrawCtx, Params, SimModel, SimModule } from '../../types';
import { card, clamp, K, plot, ro, seg, dot } from './kit';
import { flag, num } from '../util';

const N = 200;
const L = 10;
const DX = L / N;
const SIG = 0.3;

interface SW extends SimModel {
  t: number;
  c: number;
  fixed: boolean;
  amp: number;
  cur: Float64Array;
  prev: Float64Array;
  peak(): number;
}

function create(p: Params): SimModel {
  const c = clamp(num(p, 'speed', 4), 1, 10);
  const amp = clamp(num(p, 'amp', 0.6), 0.2, 1);
  const fixed = flag(p, 'fixedEnd', true);
  const cur = new Float64Array(N + 1);
  const prev = new Float64Array(N + 1);
  const dt0 = 1 / 120;
  for (let i = 0; i <= N; i++) {
    const x = i * DX;
    cur[i] = amp * Math.exp(-((x - 2) ** 2) / (2 * SIG * SIG));
    // A right-moving pulse: the previous frame is the same shape shifted back by c*dt.
    prev[i] = amp * Math.exp(-((x - 2 + c * dt0) ** 2) / (2 * SIG * SIG));
  }
  if (fixed) {
    cur[0] = 0;
    prev[0] = 0;
  }
  const m: SW = {
    t: 0,
    c,
    fixed,
    amp,
    cur,
    prev,
    peak() {
      let best = 0;
      for (let i = 0; i <= N; i++) best = Math.max(best, Math.abs(m.cur[i] ?? 0));
      return best;
    },
    step(dt: number) {
      const sub = Math.max(1, Math.ceil(dt / (0.5 * DX / c)));
      const h = dt / sub;
      const r2 = (c * h / DX) ** 2;
      for (let s = 0; s < sub; s++) {
        const a = m.cur;
        const b = m.prev;
        for (let i = 1; i < N; i++) {
          b[i] = 2 * a[i]! - b[i]! + r2 * (a[i + 1]! - 2 * a[i]! + a[i - 1]!);
        }
        if (m.fixed) {
          b[0] = 0;
          b[N] = 0;
        } else {
          b[0] = b[1] ?? 0;
          b[N] = b[N - 1] ?? 0;
        }
        m.prev = a;
        m.cur = b;
      }
      m.t += dt;
    },
    readouts() {
      return [
        ro('speed', 'سرعة الموجة', 'Wave speed', c, 'm/s', 1),
        ro('arrive', 'زمن الوصول للطرف', 'Time to reach the end', L / c, 's', 2),
        ro('round', 'زمن الذهاب والعودة', 'Round trip', (2 * L) / c, 's', 2),
        ro('t', 'الزمن', 'Time', m.t, 's', 2),
        ro('peak', 'أكبر إزاحة الآن', 'Largest displacement now', m.peak(), 'm', 2),
      ];
    },
    bars(): Bar[] {
      return [{ key: 'peak', label: { ar: 'الإزاحة', en: 'Displacement' }, value: m.peak(), max: amp, color: K.blue }];
    },
  };
  return m;
}

export default {
  animated: true,
  create,
  draw(d: DrawCtx, model: SimModel) {
    const m = model as SW;
    const { ctx, w, h } = d;
    const t = (ar: string, en: string) => (d.isAr ? ar : en);
    card(d, t('نبضة على حبل', 'Pulse on a string'));
    const pl = plot(ctx, [70, 64, w - 34, h - 86], [0, L], [-1, 1], t('الموضع x (م)', 'Position x (m)'), t('الإزاحة (م)', 'Displacement (m)'));
    const pts: number[][] = [];
    for (let i = 0; i <= N; i += 2) pts.push([pl.X(i * DX), pl.Y(m.cur[i] ?? 0)]);
    seg(ctx, pts, K.blue, 3);
    const y0 = pl.Y(0);
    // Ends: a wall for a fixed end, a small ring for a free end.
    if (m.fixed) {
      seg(ctx, [[pl.x0 - 2, y0 - 26], [pl.x0 - 2, y0 + 26]], K.ink, 4);
      seg(ctx, [[pl.x1 + 2, y0 - 26], [pl.x1 + 2, y0 + 26]], K.ink, 4);
    } else {
      dot(ctx, pl.x0, y0, 5, '#ffffff', K.ink);
      dot(ctx, pl.x1, y0, 5, '#ffffff', K.ink);
    }
  },
} satisfies SimModule;
