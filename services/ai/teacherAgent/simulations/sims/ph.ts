import type { DrawCtx, Params, Readout, SimModel, SimModule } from '../types';
import { clear, line, text } from '../core/draw';
import { COLORS, finite, num } from './util';

/** Largest volume the burette can add, in mL. */
const BURETTE_ML = 50;
/** Volume that fills the beaker, in mL. */
const BEAKER_ML = 100;

/** Strong acid with strong base: the excess H+ or OH- sets the pH of the whole mixture. */
export function phOf(acidC: number, acidV: number, baseC: number, baseV: number): number {
  const net = acidC * acidV - baseC * baseV;
  const total = acidV + baseV;
  if (total <= 0 || Math.abs(net) < 1e-12) return 7;
  if (net > 0) return -Math.log10(net / total);
  return 14 + Math.log10(-net / total);
}

/** Red for acid, green near 7, blue for base. */
function hueOf(pH: number): number {
  return Math.max(0, Math.min(260, (260 * pH) / 14));
}

interface PhModel extends SimModel {
  acidC: number;
  acidV: number;
  baseC: number;
  vb: number;
  rate: number;
  pH(): number;
}

function create(p: Params): SimModel {
  const acidC = Math.max(0.001, num(p, 'acidConc', 0.1));
  const baseC = Math.max(0.001, num(p, 'baseConc', 0.1));
  const acidV = Math.max(1, num(p, 'acidVolume', 25));
  const rate = Math.max(0.1, num(p, 'rate', 2));
  const m: PhModel = {
    acidC,
    acidV,
    baseC,
    rate,
    vb: 0,
    pH() {
      return phOf(m.acidC, m.acidV, m.baseC, m.vb);
    },
    step(dt: number) {
      m.vb = Math.min(BURETTE_ML, m.vb + m.rate * dt);
    },
    readouts(): Readout[] {
      return [
        { key: 'pH', label: { ar: 'الرقم الهيدروجيني', en: 'pH' }, value: finite(m.pH(), 7), digits: 2 },
        { key: 'added', label: { ar: 'القاعدة المضافة', en: 'Base added' }, value: m.vb, unit: 'mL', digits: 1 },
        { key: 'eq', label: { ar: 'حجم التعادل', en: 'Equivalence volume' }, value: (m.acidC * m.acidV) / m.baseC, unit: 'mL', digits: 1 },
      ];
    },
  };
  return m;
}

export default {
  animated: true,
  create,
  draw(d: DrawCtx, model: SimModel) {
    const s = model as PhModel;
    const { ctx, w, h, isAr } = d;
    clear(ctx, w, h);
    const pH = s.pH();
    const top = h * 0.2;
    const bottom = h * 0.9;
    const bh = bottom - top;
    const bw = Math.min(w * 0.3, 200);
    const bx = w * 0.1;
    const fill = Math.min(0.95, (s.acidV + s.vb) / BEAKER_ML);
    ctx.fillStyle = `hsl(${hueOf(pH)}, 85%, 62%)`;
    ctx.fillRect(bx, bottom - fill * bh, bw, fill * bh);
    ctx.strokeStyle = 'rgba(15,23,42,0.6)';
    ctx.lineWidth = 2;
    ctx.strokeRect(bx, top, bw, bh);
    const cx = bx + bw / 2;
    const burTop = h * 0.04;
    const burH = top - burTop - 18;
    ctx.fillStyle = 'rgba(148,163,184,0.45)';
    ctx.fillRect(cx - 7, burTop, 14, burH);
    ctx.strokeStyle = 'rgba(15,23,42,0.4)';
    ctx.strokeRect(cx - 7, burTop, 14, burH);
    text(ctx, isAr ? `قاعدة ${s.baseC} مولار` : `Base ${s.baseC} M`, cx + 14, burTop + 10, { size: 13, color: COLORS.muted, align: isAr ? 'right' : 'left' });
    const sx = w * 0.62;
    const sw = 26;
    for (let i = 0; i < 140; i++) {
      ctx.fillStyle = `hsl(${hueOf((i / 140) * 14)}, 85%, 60%)`;
      ctx.fillRect(sx, bottom - ((i + 1) / 140) * bh, sw, bh / 140 + 1);
    }
    ctx.strokeStyle = 'rgba(15,23,42,0.5)';
    ctx.strokeRect(sx, top, sw, bh);
    for (const v of [0, 7, 14]) {
      text(ctx, String(v), sx + sw + 8, bottom - (v / 14) * bh, { size: 13, color: COLORS.muted });
    }
    const marker = bottom - (Math.min(14, Math.max(0, pH)) / 14) * bh;
    line(ctx, [[sx - 8, marker], [sx + sw + 4, marker]], COLORS.ink, 3);
    text(ctx, `pH ${pH.toFixed(2)}`, sx - 12, marker - 14, { size: 15, align: 'right', weight: 700, color: COLORS.ink });
    const tag = pH < 6.5 ? (isAr ? 'حمضي' : 'Acidic') : pH > 7.5 ? (isAr ? 'قاعدي' : 'Basic') : (isAr ? 'متعادل' : 'Neutral');
    text(ctx, isAr ? 'حمض قوي وقاعدة قوية' : 'Strong acid and strong base', isAr ? w - 14 : 14, 16, { size: 14, align: isAr ? 'right' : 'left', color: COLORS.ink });
    text(ctx, tag, isAr ? w - 14 : 14, 36, { size: 14, align: isAr ? 'right' : 'left', color: COLORS.muted });
  },
} satisfies SimModule;
