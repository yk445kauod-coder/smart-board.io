import type { DrawCtx, Params, SimModel, SimModule } from '../../types';
import { card, clamp, K, dot, fmt, label, ro } from './kit';
import { num } from '../util';

const KE = 8.99e9;
const XR = 2.5;
const YR = 1.6;

function charges(p: Params) {
  const q1 = clamp(num(p, 'q1', 2), -5, 5) * 1e-6;
  const q2 = clamp(num(p, 'q2', -2), -5, 5) * 1e-6;
  const s = clamp(num(p, 'separation', 1.6), 0.5, 3);
  return [
    { x: -s / 2, y: 0, q: q1 },
    { x: s / 2, y: 0, q: q2 },
  ];
}

function potentialAt(cs: { x: number; y: number; q: number }[], x: number, y: number): number {
  let v = 0;
  for (const c of cs) v += (KE * c.q) / Math.sqrt((x - c.x) ** 2 + (y - c.y) ** 2 + 0.01);
  return v;
}

function create(p: Params): SimModel {
  const cs = charges(p);
  const px = clamp(num(p, 'probeX', 1), -2, 2);
  const py = clamp(num(p, 'probeY', 0.8), -2, 2);
  const V = potentialAt(cs, px, py);
  return {
    step() {
      // Static map.
    },
    readouts() {
      return [
        ro('V', 'الجهد عند المسبار', 'Potential at probe', V / 1000, 'kV', 2),
        ro('q1', 'شحنة الأولى', 'First charge', clamp(num(p, 'q1', 2), -5, 5), 'µC', 1),
        ro('q2', 'شحنة الثانية', 'Second charge', clamp(num(p, 'q2', -2), -5, 5), 'µC', 1),
        ro('sep', 'المسافة بين الشحنتين', 'Separation', clamp(num(p, 'separation', 1.6), 0.5, 3), 'm', 2),
      ];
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
    card(d, t('خطوط تساوي الجهد', 'Equipotential map'));
    const box: [number, number, number, number] = [44, 64, w - 26, h - 84];
    const bw = box[2] - box[0];
    const bh = box[3] - box[1];
    const cols = 90;
    const rows = 60;
    const cw = bw / cols;
    const ch = bh / rows;
    const vScale = 20000; // volts for full colour
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const x = -XR + ((i + 0.5) / cols) * 2 * XR;
        const y = YR - ((j + 0.5) / rows) * 2 * YR;
        const V = potentialAt(cs, x, y);
        const s = Math.tanh(V / vScale);
        // White at zero, red for positive, blue for negative.
        const a = Math.abs(s);
        const base = s > 0 ? [220, 38, 38] : [37, 99, 235];
        const r = Math.round(255 + (base[0]! - 255) * a);
        const g = Math.round(255 + (base[1]! - 255) * a);
        const b = Math.round(255 + (base[2]! - 255) * a);
        ctx.fillStyle = `rgb(${r},${g},${b})`;
        ctx.fillRect(box[0] + i * cw, box[1] + j * ch, cw + 0.5, ch + 0.5);
      }
    }
    ctx.strokeStyle = K.faint;
    ctx.strokeRect(box[0], box[1], bw, bh);
    const X = (x: number) => box[0] + ((x + XR) / (2 * XR)) * bw;
    const Y = (y: number) => box[1] + ((YR - y) / (2 * YR)) * bh;
    for (const c of cs) {
      dot(ctx, X(c.x), Y(c.y), 7, c.q > 0 ? K.red : K.blue, '#ffffff');
      label(ctx, c.q > 0 ? '+' : '−', X(c.x), Y(c.y) - 12, { size: 12, color: K.ink, align: 'center', weight: 700 });
    }
    const px = clamp(num(params, 'probeX', 1), -2, 2);
    const py = clamp(num(params, 'probeY', 0.8), -2, 2);
    dot(ctx, X(px), Y(py), 6, K.amber, '#ffffff');
    const V = potentialAt(cs, px, py);
    label(ctx, t(`جهد المسبار ${fmt(V / 1000, 1)} kV`, `Probe potential ${fmt(V / 1000, 1)} kV`), w / 2, h - 30, { size: 13, color: K.ink, align: 'center', weight: 700 });
    label(ctx, t('الأحمر: جهد موجب، الأزرق: جهد سالب، الأبيض: صفر تقريباً', 'Red: positive potential, blue: negative, white: about zero'), w / 2, h - 12, { size: 11, color: K.sub, align: 'center' });
  },
} satisfies SimModule;
