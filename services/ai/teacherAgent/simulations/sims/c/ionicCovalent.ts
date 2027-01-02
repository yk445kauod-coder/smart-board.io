import type { DrawCtx, Params, SimModel, SimModule } from '../../types';
import { card, clamp, K, label, ro, pick, dot, atom, seg } from './kit';
import { num } from '../util';

interface Pair {
  a: string;
  b: string;
  chi: [number, number];
  kind: 'ionic' | 'polar' | 'nonpolar';
}

const PAIRS: Pair[] = [
  { a: 'Na', b: 'Cl', chi: [0.93, 3.16], kind: 'ionic' },
  { a: 'H', b: 'Cl', chi: [2.2, 3.16], kind: 'polar' },
  { a: 'H', b: 'H', chi: [2.2, 2.2], kind: 'nonpolar' },
];

const PERIOD = 6;

function read(p: Params) {
  return { pair: Math.round(clamp(num(p, 'pair', 0), 0, 2)) };
}

function create(p: Params): SimModel {
  const v = read(p);
  const pr = PAIRS[v.pair] ?? PAIRS[0];
  const dEN = pr ? Math.abs(pr.chi[1] - pr.chi[0]) : 0;
  const m: SimModel & { t: number } = {
    t: 0,
    step(dt: number) {
      m.t += dt;
    },
    readouts() {
      const code = pr?.kind === 'ionic' ? 2 : pr?.kind === 'polar' ? 1 : 0;
      return [
        ro('den', 'فرق الكهرسلبية', 'Electronegativity difference', dEN, '', 2),
        ro('type', 'نوع الرابطة (0 تساهمية، 1 قطبية، 2 أيونية)', 'Bond type (0 covalent, 1 polar, 2 ionic)', code, '', 0),
      ];
    },
  };
  return m;
}

export default {
  animated: true,
  create,
  draw(d: DrawCtx, model: SimModel, params: Params) {
    const m = model as SimModel & { t: number };
    const { ctx, w, h } = d;
    const t = pick(d);
    const v = read(params);
    const pr = PAIRS[v.pair] ?? PAIRS[0];
    if (!pr) return;
    card(d, t('الرابطة الأيونية والتساهمية', 'Ionic vs covalent bonds'));
    const y = h * 0.45;
    const xa = w * 0.28;
    const xb = w * 0.72;
    const phase = ((m.t % PERIOD) + PERIOD) % PERIOD / PERIOD;
    const title = pr.kind === 'ionic' ? t('نقل إلكترون (أيونية)', 'Electron transfer (ionic)') : pr.kind === 'polar' ? t('مشاركة غير متساوية (قطبية)', 'Unequal sharing (polar)') : t('مشاركة متساوية (غير قطبية)', 'Equal sharing (nonpolar)');
    label(ctx, title, w / 2, 58, { size: 14, weight: 700, align: 'center', color: K.violet });
    if (pr.kind === 'ionic') {
      // First half: electron moves from the metal to the non-metal. Second half: ions attract.
      const moveP = Math.min(1, phase / 0.45);
      const sep = phase < 0.5 ? 0 : Math.min(1, (phase - 0.5) / 0.3) * 0;
      const ex = xa + (xb - xa) * moveP * 0.5 + (phase < 0.45 ? 0 : 0);
      atom(ctx, xa, y, 34, pr.a, undefined);
      atom(ctx, xb, y, 38, pr.b, undefined);
      if (phase < 0.5) dot(ctx, xa + (xb - xa) * 0.5 * moveP - 0, y - 50 * (1 - moveP * 0.3), 7, K.blue, '#ffffff');
      void ex;
      void sep;
      if (phase >= 0.5) {
        // Ions: Na+ and Cl- pulled together by the attraction.
        const pull = 0.5 + 0.5 * Math.sin((phase - 0.5) * Math.PI * 2);
        const gap = 120 * (0.35 + 0.25 * pull);
        atom(ctx, w / 2 - gap / 2, y, 30, `${pr.a}⁺`, K.violet);
        atom(ctx, w / 2 + gap / 2, y, 34, `${pr.b}⁻`, K.green);
        seg(ctx, [[w / 2 - gap / 2 + 30, y], [w / 2 + gap / 2 - 34, y]], K.amber, 2, [4, 4]);
      }
      label(ctx, t('الفلز يعطي إلكترونا فيصير موجبا، واللافلز يأخذه فيصير سالبا', 'The metal gives an electron and becomes positive; the non-metal takes it and becomes negative'), w / 2, h - 50, { size: 11, color: K.sub, align: 'center' });
    } else {
      // Shared pair: a cloud between the atoms, displaced toward the more electronegative atom.
      const shift = pr.kind === 'polar' ? 0.35 : 0;
      const mid = w / 2 + shift * (w * 0.2);
      atom(ctx, xa, y, 34, pr.a);
      atom(ctx, xb, y, 34, pr.b);
      ctx.beginPath();
      ctx.ellipse(mid, y, 70, 30, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(37,99,235,0.14)';
      ctx.fill();
      const a1 = phase * Math.PI * 2;
      dot(ctx, mid - 35 + Math.cos(a1) * 30, y + Math.sin(a1) * 12, 6, K.blue, '#fff');
      dot(ctx, mid + 35 - Math.cos(a1) * 30, y - Math.sin(a1) * 12, 6, K.blue, '#fff');
      label(ctx, t('زوج الإلكترونات مشترك بين الذرتين', 'The electron pair is shared by both atoms'), w / 2, h - 50, { size: 11, color: K.sub, align: 'center' });
    }
    label(ctx, `${pr.a}–${pr.b}`, w / 2, h - 30, { size: 14, weight: 700, align: 'center' });
  },
} satisfies SimModule;
