import type { DrawCtx, Params, SimModel, SimModule } from '../../types';
import { card, clamp, K, dot, fmt, label, ro, seg } from './kit';
import { flag, num } from '../util';

// Point-dipole field in the plane, distances in cm. Magnet lies on the x axis.
function field(mx: number, x: number, y: number): [number, number] {
  const r2 = Math.max(x * x + y * y, 1.2 * 1.2);
  const r = Math.sqrt(r2);
  const rx = x / r;
  const ry = y / r;
  const mdr = mx * rx;
  const k = 1 / (r2 * r);
  return [k * (3 * mdr * rx - mx), k * (3 * mdr * ry)];
}

function create(p: Params): SimModel {
  const s = clamp(num(p, 'strength', 1), 0.5, 2);
  const flip = flag(p, 'flip', false);
  const px = clamp(num(p, 'probeX', 1.5), -3, 3);
  const py = clamp(num(p, 'probeY', 1), -3, 3);
  const mx = (flip ? -1 : 1) * s;
  const [bx, by] = field(mx, px, py);
  const B = Math.hypot(bx, by);
  const ang = (Math.atan2(by, bx) * 180) / Math.PI;
  return {
    step() {
      // Static field.
    },
    readouts() {
      return [
        ro('B', 'قوة المجال عند المسبار (نسبية)', 'Field strength at probe (relative)', B, '', 3),
        ro('ang', 'اتجاه المجال عند المسبار', 'Field direction at probe', ang, '°', 0),
        ro('r', 'بعد المسبار عن المركز', 'Distance from centre', Math.hypot(px, py), 'cm', 2),
        ro('pole', 'القطب الموجب للمغناطيس (1 = يمين)', 'North pole on the right (1 = yes)', flip ? 0 : 1, '', 0),
      ];
    },
  };
}

export default {
  animated: false,
  create,
  draw(d: DrawCtx, _model: SimModel, params: Params) {
    const s = clamp(num(params, 'strength', 1), 0.5, 2);
    const flip = flag(params, 'flip', false);
    const { ctx, w, h } = d;
    const t = (ar: string, en: string) => (d.isAr ? ar : en);
    card(d, t('المغناطيس الساق ومجاله', 'Bar magnet and its field'));
    const box: [number, number, number, number] = [44, 64, w - 26, h - 70];
    const sc = Math.min((box[2] - box[0]) / 12, (box[3] - box[1]) / 8);
    const cx = (box[0] + box[2]) / 2;
    const cy = (box[1] + box[3]) / 2;
    const X = (x: number) => cx + x * sc;
    const Y = (y: number) => cy - y * sc;
    const mx = (flip ? -1 : 1) * s;
    // Field lines: start near the north pole and stop at the south pole.
    const startPole = flip ? -2 : 2;
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2;
      let x = startPole + Math.cos(a) * 0.9;
      let y = Math.sin(a) * 0.9;
      const pts: number[][] = [[X(x), Y(y)]];
      for (let i = 0; i < 400; i++) {
        const [fx, fy] = field(mx, x, y);
        const mag = Math.hypot(fx, fy);
        if (mag === 0) break;
        // Move along the field, from the north pole outward.
        const step = 0.07;
        x += (fx / mag) * step;
        y += (fy / mag) * step;
        if (Math.abs(x) > 6 || Math.abs(y) > 4) break;
        pts.push([X(x), Y(y)]);
        if (Math.hypot(x + (flip ? -2 : 2), y) < 0.25 && i > 5) break;
      }
      if (pts.length > 3) seg(ctx, pts, K.violet, 1.4);
    }
    // Magnet body: left half blue (S), right half red (N).
    const mL = X(-2);
    const mR = X(2);
    const mT = Y(0.5);
    const mB = Y(-0.5);
    ctx.fillStyle = flip ? K.red : K.blue;
    ctx.fillRect(mL, mT, (mR - mL) / 2, mB - mT);
    ctx.fillStyle = flip ? K.blue : K.red;
    ctx.fillRect((mL + mR) / 2, mT, (mR - mL) / 2, mB - mT);
    label(ctx, flip ? 'N' : 'S', (mL + (mL + mR) / 2) / 2, (mT + mB) / 2 + 5, { size: 14, color: '#ffffff', align: 'center', weight: 700 });
    label(ctx, flip ? 'S' : 'N', ((mL + mR) / 2 + mR) / 2, (mT + mB) / 2 + 5, { size: 14, color: '#ffffff', align: 'center', weight: 700 });
    // Compass needles on a grid.
    for (let gx = -4; gx <= 4; gx += 2) {
      for (let gy = -3; gy <= 3; gy += 2) {
        if (Math.abs(gx) < 2.2 && Math.abs(gy) < 1) continue;
        const [fx, fy] = field(mx, gx, gy);
        const mag = Math.hypot(fx, fy) || 1;
        const L = 12;
        const x0 = X(gx);
        const y0 = Y(gy);
        seg(ctx, [[x0 - (fx / mag) * L, y0 + (fy / mag) * L], [x0, y0]], K.blue, 2);
        seg(ctx, [[x0, y0], [x0 + (fx / mag) * L, y0 - (fy / mag) * L]], K.red, 2);
      }
    }
    const px = clamp(num(params, 'probeX', 1.5), -3, 3);
    const py = clamp(num(params, 'probeY', 1), -3, 3);
    dot(ctx, X(px), Y(py), 6, K.amber, '#ffffff');
    label(ctx, t('المسبار', 'Probe'), X(px), Y(py) - 12, { size: 11, color: K.amber, align: 'center', weight: 700 });
    label(ctx, t('خطوط المجال من الشمال (N) إلى الجنوب (S)، والإبر تشير إلى الشمال', 'Field lines leave N and enter S; compass needles point north'), w / 2, h - 18, { size: 11, color: K.sub, align: 'center' });
  },
} satisfies SimModule;
