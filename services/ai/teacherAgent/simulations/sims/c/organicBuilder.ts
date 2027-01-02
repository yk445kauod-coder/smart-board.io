import type { DrawCtx, Params, SimModel, SimModule } from '../../types';
import { card, clamp, K, label, ro, pick, dot, seg } from './kit';
import { num, flag } from '../util';

const PREF = ['meth', 'eth', 'prop', 'but', 'pent', 'hex', 'hept', 'oct'];
/** Structural isomers of the alkanes C1..C8. */
const ISO = [1, 1, 1, 2, 3, 5, 9, 18];

function nameOf(n: number, alkene: boolean): string {
  const p = PREF[n - 1] ?? '';
  if (!alkene) return `${p}ane`;
  if (n < 2) return '-';
  if (n === 2) return 'ethene';
  if (n === 3) return 'propene';
  return `${p}-1-ene`;
}

function read(p: Params) {
  return {
    n: Math.round(clamp(num(p, 'carbons', 4), 1, 8)),
    alkene: flag(p, 'alkene', false),
  };
}

function create(p: Params): SimModel {
  const v = read(p);
  const H = v.alkene ? 2 * v.n : 2 * v.n + 2;
  return {
    step() {
      /* static */
    },
    readouts() {
      return [
        ro('C', 'عدد ذرات الكربون', 'Carbon atoms', v.n, '', 0),
        ro('H', 'عدد ذرات الهيدروجين', 'Hydrogen atoms', H, '', 0),
        ro('iso', 'عدد الأيزومرات (للألكانات)', 'Isomers (alkanes)', ISO[v.n - 1] ?? 1, '', 0),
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
    card(d, t('الألكانات والألكينات وتسميتها', 'Alkanes and alkenes: naming'));
    const dx = Math.min(46, (w - 60) / v.n);
    const x0 = (w - dx * (v.n - 1)) / 2;
    const ys = [150, 178];
    for (let i = 0; i < v.n; i++) {
      const x = x0 + i * dx;
      const y = ys[i % 2] ?? 160;
      if (i > 0) {
        const px = x0 + (i - 1) * dx;
        const py = ys[(i - 1) % 2] ?? 160;
        if (v.alkene && i === 1) {
          seg(ctx, [[px, py - 3], [x, y - 3]], K.ink, 2);
          seg(ctx, [[px, py + 3], [x, y + 3]], K.ink, 2);
        } else {
          seg(ctx, [[px, py], [x, y]], K.ink, 2);
        }
      }
    }
    for (let i = 0; i < v.n; i++) {
      const x = x0 + i * dx;
      const y = ys[i % 2] ?? 160;
      dot(ctx, x, y, 11, K.blue);
      label(ctx, 'C', x, y, { size: 11, weight: 700, color: '#ffffff', align: 'center' });
    }
    label(ctx, nameOf(v.n, v.alkene), w / 2, 110, { size: 18, weight: 700, align: 'center', color: K.violet });
    label(ctx, v.alkene ? t('ألكين: فيه رابطة ثنائية C=C', 'Alkene: has a C=C double bond') : t('ألكان: روابط مفردة فقط', 'Alkane: single bonds only'), w / 2, h - 56, { size: 12, color: K.sub, align: 'center' });
    label(ctx, t(`الصيغة C${v.n}H${v.alkene ? 2 * v.n : 2 * v.n + 2}`, `Formula C${v.n}H${v.alkene ? 2 * v.n : 2 * v.n + 2}`), w / 2, h - 34, { size: 13, weight: 700, align: 'center' });
    label(ctx, t('الهيدروجين غير مرسوم للتبسيط', 'Hydrogens not drawn for clarity'), w / 2, h - 16, { size: 10, color: K.sub, align: 'center' });
  },
} satisfies SimModule;
