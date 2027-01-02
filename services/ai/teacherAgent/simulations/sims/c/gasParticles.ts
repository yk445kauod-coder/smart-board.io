import type { DrawCtx, Params, SimModel, SimModule } from '../../types';
import { card, clamp, K, label, ro, pick, dot } from './kit';
import { num, rng } from '../util';

const R = 8.314;

interface Pt {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

interface GP extends SimModel {
  t: number;
  L: number;
  ps: Pt[];
}

function read(p: Params) {
  return {
    T: clamp(num(p, 'temp', 300), 200, 500),
    V: clamp(num(p, 'volume', 5), 1, 10),
    n: clamp(num(p, 'moles', 0.2), 0.05, 1),
  };
}

function create(p: Params): GP {
  const v = read(p);
  const L = v.V / 5;
  const N = Math.max(5, Math.round(v.n * 100));
  const rand = rng(11);
  const sp = 0.6 * Math.sqrt(v.T / 300);
  const ps: Pt[] = [];
  for (let i = 0; i < N; i++) {
    const a = rand() * Math.PI * 2;
    ps.push({ x: rand() * L, y: rand(), vx: sp * Math.cos(a), vy: sp * Math.sin(a) });
  }
  const m: GP = {
    t: 0,
    L,
    ps,
    step(dt: number) {
      m.t += dt;
      for (const q of ps) {
        q.x += q.vx * dt;
        q.y += q.vy * dt;
        if (q.x < 0) { q.x = -q.x; q.vx = -q.vx; }
        if (q.x > L) { q.x = 2 * L - q.x; q.vx = -q.vx; }
        if (q.y < 0) { q.y = -q.y; q.vy = -q.vy; }
        if (q.y > 1) { q.y = 2 - q.y; q.vy = -q.vy; }
      }
    },
    readouts() {
      return [
        ro('P', 'الضغط (P = nRT/V)', 'Pressure (P = nRT/V)', (v.n * R * v.T) / v.V, 'kPa', 1),
        ro('Ek', 'متوسط طاقة الحركة', 'Average kinetic energy', (1.5 * R * v.T) / 1000, 'kJ/mol', 2),
        ro('N', 'عدد الجزيئات في الرسم', 'Molecules drawn', N, '', 0),
      ];
    },
  };
  return m;
}

export default {
  animated: true,
  create,
  draw(d: DrawCtx, model: SimModel, params: Params) {
    const m = model as GP;
    const { ctx, w, h } = d;
    const t = pick(d);
    const v = read(params);
    card(d, t('نموذج الجسيمات للغاز: PV/T ثابت', 'Gas particle model: PV/T constant'));
    const s = Math.min(150, (w * 0.8) / Math.max(1, m.L));
    const x0 = (w - m.L * s) / 2;
    const top = 70;
    const bottom = top + s;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x0, top, m.L * s, s);
    for (const q of m.ps) dot(ctx, x0 + q.x * s, bottom - q.y * s, 4.5, K.blue);
    ctx.strokeStyle = K.sub;
    ctx.lineWidth = 3;
    ctx.strokeRect(x0, top, m.L * s, s);
    label(ctx, t(`الحرارة ${v.T.toFixed(0)} K`, `Temperature ${v.T.toFixed(0)} K`), w / 2, h - 60, { size: 13, weight: 700, align: 'center', color: K.red });
    label(ctx, t(`الحجم ${v.V.toFixed(1)} L`, `Volume ${v.V.toFixed(1)} L`), w / 2, h - 40, { size: 13, weight: 700, align: 'center', color: K.teal });
    label(ctx, t(`الضغط ${((v.n * R * v.T) / v.V).toFixed(1)} kPa`, `Pressure ${((v.n * R * v.T) / v.V).toFixed(1)} kPa`), w / 2, h - 20, { size: 13, weight: 700, align: 'center', color: K.violet });
  },
} satisfies SimModule;
