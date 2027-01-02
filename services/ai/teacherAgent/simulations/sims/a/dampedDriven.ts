import type { DrawCtx, Params, Readout, SimModel, SimModule } from '../../types';
import { integrate } from '../../core/integrate';
import { num } from '../util';
import { BLUE, ORANGE, MUTED, L, R, Pt, axes, clamp, line, paper, push } from './kit';

const K = 2.25;
const M = 1;
const W0 = Math.sqrt(K / M);

interface DD extends SimModel {
  x: number;
  v: number;
  t: number;
  b: number;
  W: number;
  F0: number;
  next: number;
  hist: Pt[];
}

const amp = (b: number, W: number, F0: number) => F0 / Math.sqrt((K - M * W * W) ** 2 + (b * W) ** 2);

function create(p: Params): SimModel {
  const s: DD = {
    x: 0,
    v: 0,
    t: 0,
    b: clamp(num(p, 'damping', 0.3), 0, 2),
    W: clamp(num(p, 'drive', 1.5), 0.2, 3),
    F0: clamp(num(p, 'force', 1), 0, 2),
    next: 0,
    hist: [],
    step(dt: number) {
      const y = integrate(s.t, [s.x, s.v], s.t + dt, dt, (tt, q) => [
        q[1] ?? 0,
        -K * (q[0] ?? 0) - s.b * (q[1] ?? 0) + s.F0 * Math.cos(s.W * tt),
      ]);
      s.x = y[0] ?? 0;
      s.v = y[1] ?? 0;
      s.t += dt;
      if (s.t >= s.next) {
        push(s.hist, [s.t, s.x], 400);
        s.next += 0.05;
      }
    },
    readouts(): Readout[] {
      const per = (2 * Math.PI) / s.W;
      let peak = 0;
      for (const [t, x] of s.hist) if (t >= s.t - per) peak = Math.max(peak, Math.abs(x));
      return [
        R('W', 'تردد القوة الدافعة', 'Drive frequency', s.W, 'rad/s', 2),
        R('W0', 'التردد الطبيعي', 'Natural frequency', W0, 'rad/s', 2),
        R('As', 'السعة المستقرة (نظرية)', 'Steady amplitude (theory)', amp(s.b, s.W, s.F0), 'm', 3),
        R('Ap', 'أكبر إزاحة في الدورة الأخيرة', 'Largest swing in the last cycle', peak, 'm', 3),
      ];
    },
  };
  return s;
}

export default {
  animated: true,
  create,
  draw(d: DrawCtx, model: SimModel, params: Params) {
    const m = model as DD;
    const { ctx, w, h, isAr } = d;
    paper(ctx, w, h);
    const fr = axes(ctx, w * 0.1, h * 0.14, w * 0.38, h * 0.62, [0, 3], [0, 4], L(isAr, 'تردد القوة (rad/s)', 'Drive frequency (rad/s)'), L(isAr, 'السعة (م)', 'Amplitude (m)'));
    const curve: Pt[] = [];
    for (let i = 0; i <= 120; i++) {
      const W = (3 * i) / 120;
      curve.push([fr.X(W), fr.Y(Math.min(4, amp(m.b, W, m.F0)))]);
    }
    line(ctx, curve, BLUE, 2.5);
    const cur = Math.min(4, amp(m.b, m.W, m.F0));
    ctx.beginPath();
    ctx.arc(fr.X(m.W), fr.Y(cur), 6, 0, Math.PI * 2);
    ctx.fillStyle = ORANGE;
    ctx.fill();
    const tx = axes(ctx, w * 0.56, h * 0.14, w * 0.38, h * 0.62, [Math.max(0, m.t - 20), Math.max(20, m.t)], [-Math.max(0.5, 1.1 * Math.max(0, ...m.hist.map((p) => Math.abs(p[1])))), Math.max(0.5, 1.1 * Math.max(0, ...m.hist.map((p) => Math.abs(p[1]))))], L(isAr, 'الزمن (ث)', 'Time (s)'), L(isAr, 'الإزاحة (م)', 'Displacement (m)'));
    const t0 = Math.max(0, m.t - 20);
    line(
      ctx,
      m.hist.filter((p) => p[0] >= t0).map(([t, x]) => [tx.X(t), tx.Y(x)] as Pt),
      ORANGE,
      2,
    );
    void params;
    ctx.font = '600 13px system-ui, Cairo, sans-serif';
    ctx.fillStyle = MUTED;
    ctx.textAlign = 'center';
    ctx.fillText(L(isAr, 'منحنى الرنين', 'Resonance curve'), w * 0.29, h * 0.08);
    ctx.fillText(L(isAr, 'الاستجابة بالزمن', 'Response over time'), w * 0.75, h * 0.08);
  },
};
