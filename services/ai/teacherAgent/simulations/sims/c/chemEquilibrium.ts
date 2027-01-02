import type { DrawCtx, Params, SimModel, SimModule } from '../../types';
import { card, clamp, K, label, ro, pick, dot, meter } from './kit';
import { num, rng } from '../util';

/** N2O4 <=> 2 NO2. Kp at 298 K is about 0.148 and ΔH is about +57 kJ/mol. */
const KP298 = 0.148;
const DH_OVER_R = 57200 / 8.314;

function kp(T: number): number {
  return KP298 * Math.exp(-DH_OVER_R * (1 / T - 1 / 298));
}

/** Degree of dissociation from Kp = 4 P a^2 / (1 - a^2). */
function alpha(P: number, T: number): number {
  const K0 = kp(T);
  return Math.sqrt(K0 / (4 * P + K0));
}

function read(p: Params) {
  return { P: clamp(num(p, 'pressure', 1), 0.2, 5), T: clamp(num(p, 'temp', 298), 280, 400) };
}

function create(p: Params): SimModel {
  const v = read(p);
  const a = alpha(v.P, v.T);
  return {
    step() {
      /* static */
    },
    readouts() {
      return [
        ro('alpha', 'نسبة التفكك', 'Dissociation', a * 100, '%', 1),
        ro('no2', 'نسبة NO₂ في الخليط', 'NO₂ share of the mixture', (2 * a) / (1 + a) * 100, '%', 1),
        ro('kp', 'ثابت الاتزان Kp', 'Equilibrium constant Kp', kp(v.T), '', 3),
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
    card(d, t('الاتزان الكيميائي: N₂O₄ ⇌ 2NO₂', 'Chemical equilibrium: N₂O₄ ⇌ 2NO₂'));
    const a = alpha(v.P, v.T);
    const nN = Math.round((24 * (1 - a)) / (1 + a));
    const nO = 24 - nN;
    const box = { x: w * 0.06, y: 80, w: w * 0.5, h: h - 120 };
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(box.x, box.y, box.w, box.h);
    ctx.strokeStyle = K.sub;
    ctx.lineWidth = 2;
    ctx.strokeRect(box.x, box.y, box.w, box.h);
    const rand = rng(3);
    for (let i = 0; i < 24; i++) {
      const x = box.x + 12 + rand() * (box.w - 24);
      const y = box.y + 12 + rand() * (box.h - 24);
      if (i < nN) dot(ctx, x, y, 7, '#64748b');
      else dot(ctx, x, y, 5, '#92400e');
    }
    void nO;
    const rx = w * 0.62;
    label(ctx, t('N₂O₄ (عديم اللون)', 'N₂O₄ (colourless)'), rx, 110, { size: 12, color: '#475569' });
    label(ctx, t('NO₂ (بني)', 'NO₂ (brown)'), rx, 132, { size: 12, color: '#92400e' });
    label(ctx, t(`الضغط ${v.P.toFixed(2)} atm`, `Pressure ${v.P.toFixed(2)} atm`), rx, 170, { size: 12 });
    label(ctx, t(`الحرارة ${v.T.toFixed(0)} K`, `Temperature ${v.T.toFixed(0)} K`), rx, 192, { size: 12 });
    label(ctx, t('التفكك', 'Dissociation'), rx, 226, { size: 12, weight: 700 });
    meter(ctx, rx, 240, w * 0.3, 10, a, K.amber);
    label(ctx, `${(a * 100).toFixed(1)}%`, rx, 262, { size: 12, color: K.sub });
  },
} satisfies SimModule;
