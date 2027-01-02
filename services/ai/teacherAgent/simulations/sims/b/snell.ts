import type { DrawCtx, Params, SimModel, SimModule } from '../../types';
import { card, clamp, K, dot, fmt, label, ro, seg } from './kit';
import { num } from '../util';

interface Geo {
  tir: boolean;
  theta2: number | null;
  R: number;
  critical: number | null;
}

function geometry(n1: number, n2: number, deg: number): Geo {
  const s1 = Math.sin((deg * Math.PI) / 180);
  const ratio = (n1 * s1) / n2;
  const critical = n1 > n2 ? (Math.asin(n2 / n1) * 180) / Math.PI : null;
  if (ratio >= 1) return { tir: true, theta2: null, R: 1, critical };
  const c1 = Math.cos((deg * Math.PI) / 180);
  const c2 = Math.sqrt(1 - ratio * ratio);
  const rs = (n1 * c1 - n2 * c2) / (n1 * c1 + n2 * c2);
  const rp = (n2 * c1 - n1 * c2) / (n2 * c1 + n1 * c2);
  return { tir: false, theta2: (Math.asin(ratio) * 180) / Math.PI, R: (rs * rs + rp * rp) / 2, critical };
}

function create(p: Params): SimModel {
  const n1 = clamp(num(p, 'n1', 1), 1, 2);
  const n2 = clamp(num(p, 'n2', 1.5), 1, 2.5);
  const deg = clamp(num(p, 'angle', 40), 0, 89);
  const g = geometry(n1, n2, deg);
  return {
    step() {
      // Static diagram.
    },
    readouts() {
      return [
        ro('theta1', 'زاوية السقوط', 'Angle of incidence', deg, '°', 1),
        ro('theta2', 'زاوية الانكسار', 'Angle of refraction', g.theta2 ?? 0, '°', 1),
        ro('crit', 'الزاوية الحرجة', 'Critical angle', g.critical ?? 0, '°', 1),
        ro('R', 'نسبة الانعكاس', 'Reflected fraction', g.R * 100, '%', 0),
      ];
    },
    bars() {
      return [
        { key: 'refl', label: { ar: 'منعكس', en: 'Reflected' }, value: g.R * 100, max: 100, color: K.amber },
        { key: 'trans', label: { ar: 'منكسر', en: 'Transmitted' }, value: (1 - g.R) * 100, max: 100, color: K.blue },
      ];
    },
  };
}

export default {
  animated: false,
  create,
  draw(d: DrawCtx, _model: SimModel, params: Params) {
    const n1 = clamp(num(params, 'n1', 1), 1, 2);
    const n2 = clamp(num(params, 'n2', 1.5), 1, 2.5);
    const deg = clamp(num(params, 'angle', 40), 0, 89);
    const g = geometry(n1, n2, deg);
    const { ctx, w, h } = d;
    const t = (ar: string, en: string) => (d.isAr ? ar : en);
    card(d, t('انكسار الضوء (قانون سنل)', "Light refraction (Snell's law)"));
    const cx = w / 2;
    const cy = h * 0.48;
    const L = Math.min(w, h) * 0.38;
    const th = (deg * Math.PI) / 180;
    // Medium 1 (top) and medium 2 (bottom). Higher index = darker tint.
    ctx.fillStyle = 'rgba(191,219,254,0.35)';
    ctx.fillRect(40, 60, w - 80, cy - 60);
    ctx.fillStyle = 'rgba(167,243,208,0.35)';
    ctx.fillRect(40, cy, w - 80, h - 100 - cy);
    seg(ctx, [[40, cy], [w - 40, cy]], K.ink, 1.5);
    seg(ctx, [[cx, cy - L], [cx, cy + L]], K.faint, 1, [6, 5]);
    label(ctx, t(`وسط 1  n = ${fmt(n1, 2)}`, `Medium 1  n = ${fmt(n1, 2)}`), 52, 80, { size: 12, color: K.sub, align: d.isAr ? 'right' : 'left' });
    label(ctx, t(`وسط 2  n = ${fmt(n2, 2)}`, `Medium 2  n = ${fmt(n2, 2)}`), 52, h - 70, { size: 12, color: K.sub, align: d.isAr ? 'right' : 'left' });
    // Incident ray and reflected ray.
    seg(ctx, [[cx - L * Math.sin(th), cy - L * Math.cos(th)], [cx, cy]], K.red, 3);
    seg(ctx, [[cx, cy], [cx + L * Math.sin(th), cy - L * Math.cos(th)]], K.amber, 2.5, g.tir ? undefined : [6, 4]);
    if (!g.tir && g.theta2 !== null) {
      const t2 = (g.theta2 * Math.PI) / 180;
      seg(ctx, [[cx, cy], [cx + L * Math.sin(t2), cy + L * Math.cos(t2)]], K.blue, 3);
    }
    dot(ctx, cx, cy, 4, K.ink);
    label(ctx, g.tir ? t('انعكاس كلي تام', 'Total internal reflection') : t('شعاع منكسر', 'Refracted ray'), w / 2, h - 36, { size: 13, color: g.tir ? K.red : K.blue, align: 'center', weight: 700 });
    label(ctx, t('الأحمر: الساقط، الأصفر: المنعكس، الأزرق: المنكسر', 'Red: incident, amber: reflected, blue: refracted'), w / 2, h - 16, { size: 11, color: K.sub, align: 'center' });
  },
} satisfies SimModule;
