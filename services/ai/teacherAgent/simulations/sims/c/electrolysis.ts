import type { DrawCtx, Params, SimModel, SimModule } from '../../types';
import { card, clamp, K, label, ro, pick, dot } from './kit';
import { num } from '../util';

const F = 96485;
const METALS = [
  { ar: 'النحاس Cu (Cu²⁺)', en: 'Copper Cu (Cu²⁺)', M: 63.55, n: 2, col: '#b45309' },
  { ar: 'الفضة Ag (Ag⁺)', en: 'Silver Ag (Ag⁺)', M: 107.87, n: 1, col: '#94a3b8' },
  { ar: 'الألومنيوم Al (Al³⁺)', en: 'Aluminium Al (Al³⁺)', M: 26.98, n: 3, col: '#a8a29e' },
];
const FALLBACK = METALS[0] ?? { ar: '', en: '', M: 63.55, n: 2, col: '#b45309' };

function metalAt(i: number) {
  return METALS[i] ?? FALLBACK;
}

function read(p: Params) {
  return {
    metal: Math.round(clamp(num(p, 'metal', 0), 0, 2)),
    I: clamp(num(p, 'current', 1), 0.1, 5),
    min: clamp(num(p, 'minutes', 10), 0, 60),
  };
}

/** Faraday: m = I t M / (n F). */
function massDeposited(v: ReturnType<typeof read>): number {
  const mt = metalAt(v.metal);
  return (v.I * v.min * 60 * mt.M) / (mt.n * F);
}

interface EL extends SimModel {
  t: number;
}

function create(p: Params): EL {
  const v = read(p);
  const m: EL = {
    t: 0,
    step(dt: number) {
      m.t += dt;
    },
    readouts() {
      return [
        ro('mass', 'كتلة الفلز المترسب', 'Metal deposited', massDeposited(v), 'g', 3),
        ro('charge', 'الشحنة المارة', 'Charge passed', v.I * v.min * 60, 'C', 0),
        ro('e', 'عدد مولات الإلكترونات', 'Moles of electrons', (v.I * v.min * 60) / F, 'mol', 4),
      ];
    },
  };
  return m;
}

export default {
  animated: true,
  create,
  draw(d: DrawCtx, model: SimModel, params: Params) {
    const m = model as EL;
    const { ctx, w, h } = d;
    const t = pick(d);
    const v = read(params);
    card(d, t('التحليل الكهربائي وقانون فاراداي', 'Electrolysis and Faraday'));
    const mt = metalAt(v.metal);
    const cx = w / 2;
    const top = 90;
    const bot = h - 60;
    ctx.fillStyle = 'rgba(147,197,253,0.45)';
    ctx.fillRect(w * 0.15, top + 30, w * 0.7, bot - top - 30);
    ctx.strokeStyle = K.sub;
    ctx.lineWidth = 2;
    ctx.strokeRect(w * 0.15, top + 30, w * 0.7, bot - top - 30);
    // Cathode (negative, metal deposits) on the left, anode (positive) on the right.
    const progress = clamp(massDeposited(v) / 2, 0, 1);
    const cathX = w * 0.3;
    const anX = w * 0.7;
    ctx.fillStyle = '#475569';
    ctx.fillRect(cathX - 5, top - 10, 10, bot - top + 10);
    ctx.fillRect(anX - 5, top - 10, 10, bot - top + 10);
    ctx.fillStyle = mt.col;
    ctx.fillRect(cathX - 14, bot - 8 - progress * (bot - top - 60), 28, progress * (bot - top - 60));
    for (let i = 0; i < 6; i++) {
      const ph = (m.t * 0.2 + i / 6) % 1;
      dot(ctx, anX - ph * (anX - cathX), top + 50 + i * 20, 4, K.teal);
    }
    label(ctx, t('كاثود (−): يترسب الفلز', 'Cathode (−): metal deposits'), cathX, top - 22, { size: 11, align: 'center', color: K.blue });
    label(ctx, t('أنود (+)', 'Anode (+)'), anX, top - 22, { size: 11, align: 'center', color: K.red });
    label(ctx, d.isAr ? mt.ar : mt.en, cx, h - 40, { size: 12, weight: 700, align: 'center' });
    label(ctx, t(`الكتلة المترسبة ${massDeposited(v).toFixed(3)} g`, `Deposited ${massDeposited(v).toFixed(3)} g`), cx, h - 20, { size: 12, color: K.sub, align: 'center' });
  },
} satisfies SimModule;
