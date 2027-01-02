import type { DrawCtx, Params, SimModel, SimModule } from '../../types';
import { card, clamp, K, label, ro, dot, pick, cpk } from './kit';
import { num } from '../util';
import { elementOf } from './data';

interface AB extends SimModel {
  t: number;
  p: number;
  n: number;
  e: number;
}

function read(p: Params) {
  return {
    p: Math.round(clamp(num(p, 'protons', 6), 1, 20)),
    n: Math.round(clamp(num(p, 'neutrons', 6), 0, 20)),
    e: Math.round(clamp(num(p, 'electrons', 6), 0, 20)),
  };
}

function create(p: Params): SimModel {
  const v = read(p);
  const m: AB = {
    t: 0,
    ...v,
    step(dt: number) {
      m.t += dt;
    },
    readouts() {
      const charge = m.p - m.e;
      const mass = m.p * 1.00728 + m.n * 1.00866 + m.e * 0.000549;
      return [
        ro('Z', 'العدد الذري Z (البروتونات)', 'Atomic number Z (protons)', m.p, '', 0),
        ro('A', 'العدد الكتلي A', 'Mass number A', m.p + m.n, '', 0),
        ro('q', 'الشحنة الكهربية', 'Electric charge', charge, '', 0),
        ro('mass', 'الكتلة التقريبية', 'Approximate mass', mass, 'u', 3),
      ];
    },
  };
  return m;
}

const SHELLS = [2, 8, 8];

export default {
  animated: true,
  create,
  draw(d: DrawCtx, model: SimModel, params: Params) {
    const m = model as AB;
    const { ctx, w, h } = d;
    const t = pick(d);
    const v = read(params);
    card(d, t('بناء الذرة', 'Atom builder'));
    const cx = w * 0.5;
    const cy = h * 0.47;
    const s = Math.min(w, h);
    // Electron shells.
    [0.2, 0.3, 0.4].forEach((f, i) => {
      ctx.beginPath();
      ctx.arc(cx, cy, s * f, 0, Math.PI * 2);
      ctx.strokeStyle = K.grid;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 4]);
      ctx.stroke();
      ctx.setLineDash([]);
      label(ctx, `n=${i + 1}`, cx + s * f * 0.71, cy - s * f * 0.71, { size: 10, color: K.faint });
    });
    // Nucleus: protons and neutrons packed on a spiral.
    const total = v.p + v.n;
    for (let i = 0; i < total; i++) {
      const a = i * 2.4;
      const r = 5.5 * Math.sqrt(i + 1);
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      if (i < v.p) dot(ctx, x, y, 6.5, K.red, '#ffffff');
      else dot(ctx, x, y, 6.5, '#94a3b8', '#ffffff');
    }
    // Electrons placed on shells, orbiting slowly.
    let left = v.e;
    let idx = 0;
    for (let k = 0; k < SHELLS.length && left > 0; k++) {
      const cap = SHELLS[k] ?? 2;
      const inShell = Math.min(cap, left);
      const rad = s * (0.2 + 0.1 * k);
      for (let j = 0; j < inShell; j++) {
        const ang = (j / inShell) * Math.PI * 2 + m.t * (1.4 - k * 0.4) + idx * 0.1;
        dot(ctx, cx + Math.cos(ang) * rad, cy + Math.sin(ang) * rad, 6, K.blue, '#ffffff');
        idx++;
      }
      left -= inShell;
    }
    // Symbol with mass number, atomic number and charge.
    const el = elementOf(v.p);
    const charge = v.p - v.e;
    const chargeTxt = charge === 0 ? '' : `${Math.abs(charge)}${charge > 0 ? '+' : '-'}`;
    const align = d.isAr ? 'right' : 'left';
    const sx = d.isAr ? w - 40 : 40;
    label(ctx, `${v.p + v.n}${el.sym}`, sx, 64, { size: 26, weight: 700, align, color: cpk(el.sym) });
    label(ctx, chargeTxt ? `${el.sym}` : '', sx, 94, { size: 11, color: K.sub, align });
    label(ctx, d.isAr ? el.ar : el.en, sx, 110, { size: 15, weight: 700, align });
    label(ctx, chargeTxt ? t(`أيون بشحنة ${chargeTxt}`, `Ion with charge ${chargeTxt}`) : t('ذرة متعادلة', 'Neutral atom'), sx, 132, { size: 12, color: charge === 0 ? K.green : K.amber, align });
    label(ctx, t(`بروتون ${v.p}  نيوترون ${v.n}  إلكترون ${v.e}`, `Protons ${v.p}  Neutrons ${v.n}  Electrons ${v.e}`), w / 2, h - 18, { size: 12, color: K.sub, align: 'center' });
    void m;
  },
} satisfies SimModule;
