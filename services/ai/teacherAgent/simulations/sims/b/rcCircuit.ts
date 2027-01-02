import type { Bar, DrawCtx, Params, SimModel, SimModule } from '../../types';
import { card, clamp, K, fmt, label, plot, ro, seg } from './kit';
import { flag, num } from '../util';

interface RC extends SimModel {
  t: number;
  tau: number;
  V0: number;
  discharge: boolean;
}

function create(p: Params): SimModel {
  const R = clamp(num(p, 'R', 10), 1, 100) * 1e3;
  const C = clamp(num(p, 'C', 100), 1, 100) * 1e-6;
  const V0 = clamp(num(p, 'V0', 9), 1, 12);
  const discharge = flag(p, 'discharge', false);
  const tau = R * C;
  const m: RC = {
    t: 0,
    tau,
    V0,
    discharge,
    step(dt: number) {
      m.t += dt;
      if (m.t > 6 * tau) m.t = 0;
    },
    readouts() {
      const e = Math.exp(-m.t / tau);
      const vc = discharge ? V0 * e : V0 * (1 - e);
      const I = (V0 / R) * e;
      return [
        ro('tau', 'ثابت الزمن τ = R·C', 'Time constant τ = R·C', tau, 's', 2),
        ro('t', 'الزمن', 'Time', m.t, 's', 2),
        ro('vc', 'جهد المكثف', 'Capacitor voltage', vc, 'V', 2),
        ro('I', 'التيار', 'Current', I * 1000, 'mA', 3),
      ];
    },
    bars(): Bar[] {
      const e = Math.exp(-m.t / tau);
      const vc = discharge ? V0 * e : V0 * (1 - e);
      return [{ key: 'vc', label: { ar: 'جهد المكثف', en: 'Capacitor voltage' }, value: vc, max: V0, color: K.blue }];
    },
  };
  return m;
}

export default {
  animated: true,
  create,
  draw(d: DrawCtx, model: SimModel) {
    const m = model as RC;
    const { ctx, w, h } = d;
    const t = (ar: string, en: string) => (d.isAr ? ar : en);
    card(d, t('شحن وتفريغ المكثف عبر مقاومة', 'Charging and discharging a capacitor'));
    const T = 5 * m.tau;
    const pl = plot(ctx, [70, 64, w - 34, h - 86], [0, T], [0, m.V0 * 1.05], t('الزمن (ث)', 'Time (s)'), t('الجهد (V)', 'Voltage (V)'));
    const vp: number[][] = [];
    const ip: number[][] = [];
    for (let i = 0; i <= 200; i++) {
      const x = (i / 200) * T;
      const e = Math.exp(-x / m.tau);
      const vc = m.discharge ? m.V0 * e : m.V0 * (1 - e);
      vp.push([pl.X(x), pl.Y(vc)]);
      ip.push([pl.X(x), pl.Y(e * m.V0)]);
    }
    seg(ctx, ip, K.amber, 2, [6, 4]);
    seg(ctx, vp, K.blue, 3);
    const ex = Math.min(m.t, T);
    const e = Math.exp(-m.t / m.tau);
    const vNow = m.discharge ? m.V0 * e : m.V0 * (1 - e);
    ctx.fillStyle = K.red;
    ctx.beginPath();
    ctx.arc(pl.X(ex), pl.Y(vNow), 5, 0, Math.PI * 2);
    ctx.fill();
    label(ctx, t('الجهد', 'Voltage'), w - 40, pl.Y(m.V0 * 0.95), { size: 12, color: K.blue, align: 'right', weight: 700 });
    label(ctx, t('التيار (نسبي)', 'Current (scaled)'), w - 40, pl.Y(m.V0 * 0.3), { size: 12, color: K.amber, align: 'right', weight: 700 });
    label(ctx, m.discharge ? t('تفريغ', 'Discharging') : t('شحن', 'Charging'), w / 2, h - 30, { size: 13, color: K.sub, align: 'center', weight: 700 });
  },
} satisfies SimModule;
