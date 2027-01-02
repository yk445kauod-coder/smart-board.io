import type { DrawCtx, Params, SimModel, SimModule } from '../../types';
import { card, clamp, K, label, ro, pick, rr } from './kit';
import { num } from '../util';

const UNIT = 104.15; // g/mol, styrene unit C8H8

function read(p: Params) {
  return { units: Math.round(clamp(num(p, 'units', 20), 5, 60)) };
}

/** Units joined so far; grows, holds briefly, then restarts. */
function shown(t: number, units: number): number {
  const cycle = units + 6;
  const k = Math.floor(t * 3) % cycle;
  return Math.min(units, k);
}

interface PM extends SimModel {
  t: number;
}

function create(p: Params): PM {
  const v = read(p);
  const m: PM = {
    t: 0,
    step(dt: number) {
      m.t += dt;
    },
    readouts() {
      return [
        ro('units', 'عدد الوحدات في السلسلة', 'Units in the chain', v.units, '', 0),
        ro('mass', 'الكتلة المولية للسلسلة', 'Molar mass of the chain', v.units * UNIT, 'g/mol', 0),
        ro('joined', 'وحدات اتصلت الآن', 'Units joined now', shown(m.t, v.units), '', 0),
      ];
    },
  };
  return m;
}

export default {
  animated: true,
  create,
  draw(d: DrawCtx, model: SimModel, params: Params) {
    const m = model as PM;
    const { ctx, w, h } = d;
    const t = pick(d);
    const v = read(params);
    card(d, t('نمو سلسلة البوليمر (بلمرة بالإضافة)', 'Polymer chain growth (addition polymerisation)'));
    const k = shown(m.t, v.units);
    const cols = Math.max(4, Math.floor((w - 40) / 34));
    const x0 = 24;
    const y0 = 100;
    for (let i = 0; i < v.units; i++) {
      const c = i % cols;
      const r = Math.floor(i / cols);
      const x = x0 + c * 34;
      const y = y0 + r * 30;
      const on = i < k;
      if (i > 0 && on && c > 0) {
        ctx.fillStyle = K.ink;
        ctx.fillRect(x - 4, y + 6, 4, 3);
      }
      rr(ctx, x, y, 30, 20, 5);
      ctx.fillStyle = on ? K.blue : K.grid;
      ctx.fill();
    }
    label(ctx, t('كل مربع = وحدة مونومر (ستايرين)', 'Each box = one monomer unit (styrene)'), w / 2, h - 60, { size: 12, color: K.sub, align: 'center' });
    label(ctx, t(`الوحدات المتصلة: ${k} من ${v.units}`, `Joined: ${k} of ${v.units}`), w / 2, h - 38, { size: 13, weight: 700, align: 'center', color: K.violet });
    label(ctx, t('بوليمر: بوليستيرين', 'Polymer: polystyrene'), w / 2, h - 18, { size: 11, color: K.sub, align: 'center' });
  },
} satisfies SimModule;
