import type { DrawCtx, Params, SimModel, SimModule } from '../../types';
import { card, clamp, K, label, ro, pick, seg, meter, fmt } from './kit';
import { num } from '../util';
import { ELEMENTS, elementOf } from './data';

const PROPS = [
  { ar: 'نصف القطر الذري (pm)', en: 'Atomic radius (pm)', get: (z: number) => elementOf(z).rad, unit: 'pm', color: K.blue },
  { ar: 'الكهرسلبية', en: 'Electronegativity', get: (z: number) => elementOf(z).chi, unit: '', color: K.violet },
  { ar: 'طاقة التأين الأولى (eV)', en: 'First ionisation energy (eV)', get: (z: number) => elementOf(z).ie, unit: 'eV', color: K.amber },
];

function read(p: Params) {
  return {
    z: Math.round(clamp(num(p, 'z', 11), 1, 20)),
    prop: Math.round(clamp(num(p, 'prop', 0), 0, 2)),
  };
}

function create(p: Params): SimModel {
  const v = read(p);
  const m: SimModel = {
    step() {
      /* static model */
    },
    readouts() {
      const e = elementOf(v.z);
      return [
        ro('z', 'العدد الذري', 'Atomic number', e.z, '', 0),
        ro('rad', 'نصف القطر الذري', 'Atomic radius', e.rad, 'pm', 0),
        ro('chi', 'الكهرسلبية (باولنج)', 'Electronegativity (Pauling)', e.chi, '', 2),
        ro('ie', 'طاقة التأين الأولى', 'First ionisation energy', e.ie, 'eV', 2),
      ];
    },
  };
  return m;
}

export default {
  animated: false,
  create,
  draw(d: DrawCtx, _model: SimModel, params: Params) {
    const { ctx, w, h } = d;
    const t = pick(d);
    const v = read(params);
    card(d, t('الاتجاهات الدورية في الجدول', 'Periodic trends'));
    const pr = PROPS[v.prop] ?? PROPS[0];
    if (!pr) return;
    const vals = ELEMENTS.map((e) => pr.get(e.z));
    const max = Math.max(...vals) || 1;
    const x0 = 34;
    const x1 = w - 30;
    const base = h - 70;
    const top = 110;
    const bw = (x1 - x0) / ELEMENTS.length;
    seg(ctx, [[x0, base], [x1, base]], K.faint, 1);
    ELEMENTS.forEach((e, i) => {
      const val = pr.get(e.z);
      const bh = (val / max) * (base - top);
      const x = x0 + i * bw + bw * 0.15;
      ctx.fillStyle = e.z === v.z ? K.ink : pr.color;
      ctx.globalAlpha = e.chi === 0 && v.prop === 1 ? 0.25 : 1;
      ctx.fillRect(x, base - bh, bw * 0.7, bh);
      ctx.globalAlpha = 1;
      label(ctx, e.sym, x + bw * 0.35, base + 12, { size: 10, align: 'center', color: e.z === v.z ? K.ink : K.sub, weight: e.z === v.z ? 800 : 500 });
    });
    label(ctx, t(pr.ar, pr.en), w / 2, 58, { size: 14, weight: 700, align: 'center', color: pr.color });
    label(ctx, t('الفترة الثانية والثالثة (Z = 1 إلى 20)', 'Periods 1 to 3 (Z = 1 to 20)'), w / 2, h - 30, { size: 11, color: K.sub, align: 'center' });
    // Value of the selected element above its bar.
    const sel = elementOf(v.z);
    const selVal = pr.get(v.z);
    const sx = x0 + (v.z - 1) * bw + bw * 0.5;
    label(ctx, fmt(selVal, v.prop === 0 ? 0 : 2), sx, base - (selVal / max) * (base - top) - 12, { size: 11, weight: 700, align: 'center' });
    meter(ctx, x0, 78, 140, 8, selVal / max, pr.color);
    label(ctx, t(`المختار: ${sel.ar}`, `Selected: ${sel.en}`), x0 + 150, 82, { size: 11, color: K.sub });
  },
} satisfies SimModule;
