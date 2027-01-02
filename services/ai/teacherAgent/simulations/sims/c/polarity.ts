import type { DrawCtx, Params, SimModel, SimModule } from '../../types';
import { card, clamp, K, label, ro, pick, arrow, atom } from './kit';
import { num } from '../util';

interface Mol {
  name: string;
  ar: string;
  atoms: Array<{ sym: string; x: number; y: number; chi: number }>;
  /** Pairs of atom indexes: the second atom is the more electronegative one. */
  bonds: Array<[number, number]>;
}

const MOLS: Mol[] = [
  { name: 'HCl', ar: 'HCl', atoms: [{ sym: 'H', x: -0.6, y: 0, chi: 2.2 }, { sym: 'Cl', x: 0.6, y: 0, chi: 3.16 }], bonds: [[0, 1]] },
  {
    name: 'CO2', ar: 'CO₂',
    atoms: [{ sym: 'O', x: -1.1, y: 0, chi: 3.44 }, { sym: 'C', x: 0, y: 0, chi: 2.55 }, { sym: 'O', x: 1.1, y: 0, chi: 3.44 }],
    bonds: [[1, 0], [1, 2]],
  },
  {
    name: 'H2O', ar: 'H₂O',
    atoms: [{ sym: 'O', x: 0, y: 0.25, chi: 3.44 }, { sym: 'H', x: -0.76, y: -0.34, chi: 2.2 }, { sym: 'H', x: 0.76, y: -0.34, chi: 2.2 }],
    bonds: [[1, 0], [2, 0]],
  },
  {
    name: 'CH4', ar: 'CH₄',
    atoms: [
      { sym: 'C', x: 0, y: 0, chi: 2.55 }, { sym: 'H', x: 0.8, y: 0.6, chi: 2.2 }, { sym: 'H', x: -0.8, y: 0.6, chi: 2.2 },
      { sym: 'H', x: 0.8, y: -0.6, chi: 2.2 }, { sym: 'H', x: -0.8, y: -0.6, chi: 2.2 },
    ],
    bonds: [[0, 1], [0, 2], [0, 3], [0, 4]],
  },
];

/** Net dipole from the bond dipoles (vector sum of bond difference times unit direction). */
function dipole(mol: Mol): { net: [number, number]; maxDen: number } {
  let nx = 0;
  let ny = 0;
  let maxDen = 0;
  for (const [a, b] of mol.bonds) {
    const A = mol.atoms[a];
    const B = mol.atoms[b];
    if (!A || !B) continue;
    const dEN = B.chi - A.chi;
    maxDen = Math.max(maxDen, dEN);
    const dx = B.x - A.x;
    const dy = B.y - A.y;
    const len = Math.hypot(dx, dy) || 1;
    nx += (dEN * dx) / len;
    ny += (dEN * dy) / len;
  }
  return { net: [nx, ny], maxDen };
}

function read(p: Params) {
  return { mol: Math.round(clamp(num(p, 'molecule', 2), 0, 3)) };
}

function create(p: Params): SimModel {
  const v = read(p);
  const mol = MOLS[v.mol] ?? MOLS[0];
  const m: SimModel = {
    step() {
      /* static */
    },
    readouts() {
      const { net, maxDen } = mol ? dipole(mol) : { net: [0, 0] as [number, number], maxDen: 0 };
      const mag = Math.hypot(net[0], net[1]);
      return [
        ro('den', 'أكبر فرق كهرسلبية في رابطة', 'Largest electronegativity difference', maxDen, '', 2),
        ro('net', 'العزم الكلي (نسبي)', 'Net dipole (relative)', mag, '', 2),
        ro('polar', 'الجزيء قطبي؟ (1 = نعم)', 'Polar molecule? (1 = yes)', mag > 0.05 ? 1 : 0, '', 0),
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
    const mol = MOLS[v.mol] ?? MOLS[0];
    card(d, t('القطبية والعزم الثنائي', 'Polarity and dipoles'));
    if (!mol) return;
    const cx = w * 0.5;
    const cy = h * 0.46;
    const S = Math.min(w, h) * 0.3;
    const X = (x: number) => cx + x * S;
    const Y = (y: number) => cy - y * S;
    for (const [a, b] of mol.bonds) {
      const A = mol.atoms[a];
      const B = mol.atoms[b];
      if (!A || !B) continue;
      ctx.beginPath();
      ctx.moveTo(X(A.x), Y(A.y));
      ctx.lineTo(X(B.x), Y(B.y));
      ctx.strokeStyle = K.sub;
      ctx.lineWidth = 3;
      ctx.stroke();
      // Bond dipole: arrow from the less to the more electronegative atom, length grows with the difference.
      const dEN = B.chi - A.chi;
      const mx = (A.x + B.x) / 2;
      const my = (A.y + B.y) / 2;
      const len = Math.hypot(B.x - A.x, B.y - A.y) || 1;
      const ux = (B.x - A.x) / len;
      const uy = (B.y - A.y) / len;
      const half = (dEN / 3.2) * 0.35 * S;
      const ox = 0;
      const oy = 0;
      arrow(ctx, X(mx) - ux * half + ox, Y(my) - uy * half + oy, X(mx) + ux * half + ox, Y(my) + uy * half + oy, K.amber, 2);
    }
    for (const a of mol.atoms) atom(ctx, X(a.x), Y(a.y), 20, a.sym);
    const { net } = dipole(mol);
    const mag = Math.hypot(net[0], net[1]);
    if (mag > 0.05) {
      const k = (mag / 1.5) * 0.5 * S;
      const ux = net[0] / mag;
      const uy = net[1] / mag;
      arrow(ctx, cx, cy + 0, cx + ux * k, cy - uy * k, K.violet, 4);
    }
    label(ctx, d.isAr ? mol.ar : mol.name, w / 2, h - 60, { size: 16, weight: 700, align: 'center' });
    label(ctx, mag > 0.05 ? t('قطبي: العزوم لا تلغي بعضها', 'Polar: the dipoles do not cancel') : t('غير قطبي: العزوم تلغي بعضها', 'Nonpolar: the dipoles cancel'), w / 2, h - 36, { size: 13, weight: 700, align: 'center', color: mag > 0.05 ? K.violet : K.green });
    label(ctx, t('السهم البرتقالي = قطبية الرابطة، البنفسجي = المحصلة', 'Orange = bond dipole, purple = net dipole'), w / 2, h - 16, { size: 10, color: K.sub, align: 'center' });
  },
} satisfies SimModule;
