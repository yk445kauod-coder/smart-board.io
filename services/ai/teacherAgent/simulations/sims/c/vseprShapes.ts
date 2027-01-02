import type { DrawCtx, Params, SimModel, SimModule } from '../../types';
import { card, clamp, K, label, ro, pick, persp, seg, dot, atom } from './kit';
import { num } from '../util';

interface Shape { ar: string; en: string; angle: number }

/** Shape by "bond pairs-lone pairs". Angles are the ideal values. */
export const SHAPES: Record<string, Shape> = {
  '2-0': { ar: 'خطي', en: 'Linear', angle: 180 },
  '3-0': { ar: 'مثلث مستوي', en: 'Trigonal planar', angle: 120 },
  '2-1': { ar: 'منحني', en: 'Bent', angle: 117 },
  '4-0': { ar: 'رباعي الأوجه', en: 'Tetrahedral', angle: 109.5 },
  '3-1': { ar: 'هرم ثلاثي', en: 'Trigonal pyramidal', angle: 107 },
  '2-2': { ar: 'منحني (زاوية)', en: 'Bent', angle: 104.5 },
  '5-0': { ar: 'ثنائي الهرم الثلاثي', en: 'Trigonal bipyramidal', angle: 120 },
  '4-1': { ar: 'على شكل منشار', en: 'Seesaw', angle: 90 },
  '3-2': { ar: 'على شكل T', en: 'T-shaped', angle: 90 },
  '2-3': { ar: 'خطي', en: 'Linear', angle: 180 },
  '6-0': { ar: 'ثماني الأوجه', en: 'Octahedral', angle: 90 },
  '5-1': { ar: 'هرم مربع', en: 'Square pyramidal', angle: 90 },
  '4-2': { ar: 'مربع مستوي', en: 'Square planar', angle: 90 },
};

const S3 = Math.sqrt(3);
/** Electron domain directions, ordered so that lone pairs take the last positions. */
function domains(n: number): number[][] {
  switch (n) {
    case 2:
      return [[1, 0, 0], [-1, 0, 0]];
    case 3:
      return [[1, 0, 0], [-0.5, 0.866, 0], [-0.5, -0.866, 0]];
    case 4:
      return [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]].map((v) => v.map((c) => c / S3));
    case 5:
      return [[0, 1, 0], [0, -1, 0], [1, 0, 0], [-0.5, 0, 0.866], [-0.5, 0, -0.866]];
    default:
      return [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  }
}

function read(p: Params) {
  const b = Math.round(clamp(num(p, 'bonds', 4), 2, 6));
  const l = Math.round(clamp(num(p, 'lonePairs', 0), 0, 3));
  const bb = b;
  const ll = Math.min(l, 6 - bb);
  return { b: bb, l: ll };
}

function create(p: Params): SimModel {
  const v = read(p);
  const sh = SHAPES[`${v.b}-${v.l}`] ?? SHAPES['4-0'];
  const m: SimModel = {
    step() {
      /* the drawing turns with time; nothing to integrate */
    },
    readouts() {
      return [
        ro('bp', 'أزواج الروابط', 'Bonding pairs', v.b, '', 0),
        ro('lp', 'الأزواج الحرة', 'Lone pairs', v.l, '', 0),
        ro('ang', 'زاوية الرابطة (تقريبا)', 'Bond angle (ideal)', sh?.angle ?? 0, '°', 1),
      ];
    },
  };
  return m;
}

export default {
  animated: true,
  create,
  draw(d: DrawCtx, _model: SimModel, params: Params, time: number) {
    const { ctx, w, h } = d;
    const t = pick(d);
    const v = read(params);
    const sh = SHAPES[`${v.b}-${v.l}`] ?? SHAPES['4-0'];
    card(d, t('أشكال الجزيئات (VSEPR)', 'Molecule shapes (VSEPR)'));
    const cx = w * 0.5;
    const cy = h * 0.46;
    const rot = time * 0.4;
    const tilt = 0.35;
    const pts = domains(v.b + v.l).map((u, i) => {
      // Rotate around y, then tilt around x, then project.
      const x1 = (u[0] ?? 0) * Math.cos(rot) + (u[2] ?? 0) * Math.sin(rot);
      const z1 = -(u[0] ?? 0) * Math.sin(rot) + (u[2] ?? 0) * Math.cos(rot);
      const y2 = (u[1] ?? 0) * Math.cos(tilt) - z1 * Math.sin(tilt);
      const z2 = (u[1] ?? 0) * Math.sin(tilt) + z1 * Math.cos(tilt);
      const P = persp([x1 * 1.0, y2 * 1.0, z2], cx, cy, 300, 3.2);
      return { x: P[0], y: P[1], z: P[2], lone: i >= v.b, i };
    });
    const order = [...pts].sort((a, b) => b.z - a.z);
    // Bonds behind the centre first, then atoms, then lone-pair lobes in front.
    for (const q of order) {
      if (!q.lone) seg(ctx, [[cx, cy], [q.x, q.y]], K.sub, 3);
    }
    for (const q of order) {
      if (q.lone) {
        ctx.beginPath();
        ctx.ellipse(cx + (q.x - cx) * 0.62, cy + (q.y - cy) * 0.62, 22, 16, Math.atan2(q.y - cy, q.x - cx), 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(124,58,237,0.22)';
        ctx.fill();
        ctx.strokeStyle = K.violet;
        ctx.lineWidth = 1;
        ctx.stroke();
      } else {
        atom(ctx, q.x, q.y, 16, 'X', K.teal);
      }
    }
    atom(ctx, cx, cy, 22, 'A', K.blue);
    dot(ctx, cx, cy, 0.1, K.blue);
    label(ctx, `AX${v.b}${v.l ? `E${v.l}` : ''}`, w / 2, h - 60, { size: 16, weight: 700, align: 'center', color: K.violet });
    label(ctx, d.isAr ? sh?.ar ?? '' : sh?.en ?? '', w / 2, h - 36, { size: 14, weight: 700, align: 'center' });
    label(ctx, t('A = الذرة المركزية، X = ذرة مرتبطة، البنفسجي = زوج حر', 'A = central atom, X = bonded atom, purple = lone pair'), w / 2, h - 16, { size: 10, color: K.sub, align: 'center' });
  },
} satisfies SimModule;
