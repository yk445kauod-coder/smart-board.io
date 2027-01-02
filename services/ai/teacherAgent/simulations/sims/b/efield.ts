import type { DrawCtx, Params, SimModel, SimModule } from '../../types';
import { card, clamp, K, dot, fmt, label, ro, seg, arrow } from './kit';
import { num } from '../util';

const KE = 8.99e9;

interface Charge {
  x: number;
  y: number;
  q: number; // coulombs
}

// World window in metres; the canvas maps it to the panel.
const XR = 2.5;
const YR = 1.6;

function charges(p: Params): Charge[] {
  const q1 = clamp(num(p, 'q1', 2), -5, 5) * 1e-6;
  const q2 = clamp(num(p, 'q2', -2), -5, 5) * 1e-6;
  const s = clamp(num(p, 'separation', 1.6), 0.5, 3);
  return [
    { x: -s / 2, y: 0, q: q1 },
    { x: s / 2, y: 0, q: q2 },
  ];
}

function fieldAt(cs: Charge[], x: number, y: number): [number, number] {
  let ex = 0;
  let ey = 0;
  for (const c of cs) {
    const dx = x - c.x;
    const dy = y - c.y;
    const r2 = dx * dx + dy * dy + 1e-4;
    const k = (KE * c.q) / (r2 * Math.sqrt(r2));
    ex += k * dx;
    ey += k * dy;
  }
  return [ex, ey];
}

function potentialAt(cs: Charge[], x: number, y: number): number {
  let v = 0;
  for (const c of cs) v += (KE * c.q) / Math.sqrt((x - c.x) ** 2 + (y - c.y) ** 2 + 1e-4);
  return v;
}

function create(p: Params): SimModel {
  const cs = charges(p);
  const px = clamp(num(p, 'probeX', 1), -2, 2);
  const py = clamp(num(p, 'probeY', 0.8), -2, 2);
  const [ex, ey] = fieldAt(cs, px, py);
  const E = Math.hypot(ex, ey);
  const V = potentialAt(cs, px, py);
  return {
    step() {
      // Static field picture.
    },
    readouts() {
      return [
        ro('E', 'شدة المجال عند المسبار', 'Field at probe', E / 1000, 'kN/C', 2),
        ro('V', 'الجهد عند المسبار', 'Potential at probe', V / 1000, 'kV', 2),
        ro('Ex', 'المركبة الأفقية', 'Horizontal component', ex / 1000, 'kN/C', 2),
        ro('Ey', 'المركبة الرأسية', 'Vertical component', ey / 1000, 'kN/C', 2),
      ];
    },
    bars() {
      return [{ key: 'E', label: { ar: 'شدة المجال', en: 'Field strength' }, value: Math.min(E / 1000, 500), max: 500, color: K.violet }];
    },
  };
}

export default {
  animated: false,
  create,
  draw(d: DrawCtx, _model: SimModel, params: Params) {
    const cs = charges(params);
    const { ctx, w, h } = d;
    const t = (ar: string, en: string) => (d.isAr ? ar : en);
    card(d, t('المجال الكهربي لشحنتين نقطيتين', 'Electric field of two point charges'));
    const box: [number, number, number, number] = [44, 64, w - 26, h - 64];
    const sc = Math.min((box[2] - box[0]) / (2 * XR), (box[3] - box[1]) / (2 * YR));
    const cx = (box[0] + box[2]) / 2;
    const cy = (box[1] + box[3]) / 2;
    const X = (x: number) => cx + x * sc;
    const Y = (y: number) => cy - y * sc;
    ctx.fillStyle = '#fbfdff';
    ctx.fillRect(box[0], box[1], box[2] - box[0], box[3] - box[1]);
    // Field lines leave positive charges and enter negative ones.
    for (const c of cs) {
      if (c.q <= 0) continue;
      for (let k = 0; k < 14; k++) {
        const a = (k / 14) * Math.PI * 2;
        let x = c.x + Math.cos(a) * 0.08;
        let y = c.y + Math.sin(a) * 0.08;
        const pts: number[][] = [[X(x), Y(y)]];
        for (let s = 0; s < 500; s++) {
          const [fx, fy] = fieldAt(cs, x, y);
          const mag = Math.hypot(fx, fy);
          if (mag === 0) break;
          x += (fx / mag) * 0.02;
          y += (fy / mag) * 0.02;
          if (Math.abs(x) > XR || Math.abs(y) > YR) break;
          let hitCharge = false;
          for (const o of cs) if (o.q < 0 && Math.hypot(x - o.x, y - o.y) < 0.08) hitCharge = true;
          pts.push([X(x), Y(y)]);
          if (hitCharge) break;
        }
        if (pts.length > 2) seg(ctx, pts, K.blue, 1.4);
      }
    }
    // Charges: red for positive, blue for negative.
    for (const c of cs) {
      const col = c.q > 0 ? K.red : K.blue;
      dot(ctx, X(c.x), Y(c.y), 12, col, '#ffffff');
      label(ctx, c.q > 0 ? '+' : '−', X(c.x), Y(c.y) + 5, { size: 14, color: '#ffffff', align: 'center', weight: 700 });
      label(ctx, `${fmt(c.q * 1e6, 1)} µC`, X(c.x), Y(c.y) - 20, { size: 11, color: K.sub, align: 'center' });
    }
    // Probe with a short field arrow.
    const px = clamp(num(params, 'probeX', 1), -2, 2);
    const py = clamp(num(params, 'probeY', 0.8), -2, 2);
    const [ex, ey] = fieldAt(cs, px, py);
    const mag = Math.hypot(ex, ey) || 1;
    dot(ctx, X(px), Y(py), 5, K.amber, '#ffffff');
    arrow(ctx, X(px), Y(py), X(px) + (ex / mag) * 46, Y(py) - (ey / mag) * 46, K.amber, 2.5);
    label(ctx, t('المسبار', 'Probe'), X(px), Y(py) - 12, { size: 11, color: K.amber, align: 'center', weight: 700 });
    label(ctx, t('خطوط المجال تبدأ من الموجب وتنتهي بالسالب', 'Field lines start on + and end on −'), w / 2, h - 18, { size: 11, color: K.sub, align: 'center' });
  },
} satisfies SimModule;
