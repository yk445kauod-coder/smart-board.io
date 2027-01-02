import type { DrawCtx, Params, SimModel, SimModule } from '../../types';
import { card, clamp, K, dot, fmt, label, ro, seg } from './kit';
import { num } from '../util';

const H_EV = 4.136; // h in units of 10^-15 eV·s, so E(eV) = 4.136 × f(10^14 Hz) × 0.1

interface PE extends SimModel {
  t: number;
  freq: number;
  workFn: number;
  intensity: number;
  spawn: number;
  electrons: { x: number; y: number; vx: number; ttl: number }[];
}

function create(p: Params): SimModel {
  const freq = clamp(num(p, 'freq', 8), 4, 12);
  const intensity = clamp(num(p, 'intensity', 60), 10, 100);
  const workFn = clamp(num(p, 'workFn', 2.3), 2, 5);
  const m: PE = {
    t: 0,
    freq,
    workFn,
    intensity,
    spawn: 0,
    electrons: [],
    step(dt: number) {
      m.t += dt;
      const ke = Math.max(0, H_EV * freq * 0.1 - workFn);
      if (ke > 0) {
        m.spawn += dt * (intensity / 100) * 12;
        while (m.spawn >= 1) {
          m.spawn -= 1;
          m.electrons.push({ x: 0, y: 0.05 + 0.9 * ((m.electrons.length * 0.618) % 1), vx: 0.4 + Math.sqrt(ke) * 0.5, ttl: 3 });
        }
      }
      for (const e of m.electrons) {
        e.x += e.vx * dt;
        e.ttl -= dt;
      }
      m.electrons = m.electrons.filter((e) => e.ttl > 0 && e.x < 1);
    },
    readouts() {
      const E = H_EV * freq * 0.1;
      const ke = Math.max(0, E - workFn);
      return [
        ro('E', 'طاقة الفوتون', 'Photon energy', E, 'eV', 2),
        ro('KE', 'أقصى طاقة حركة للإلكترون', 'Max kinetic energy', ke, 'eV', 2),
        ro('V', 'جهد الإيقاف', 'Stopping potential', ke, 'V', 2),
        ro('f0', 'التردد الحدي', 'Threshold frequency', workFn / 0.4136, '×10¹⁴ Hz', 2),
      ];
    },
  };
  return m;
}

export default {
  animated: true,
  create,
  draw(d: DrawCtx, model: SimModel) {
    const m = model as PE;
    const { ctx, w, h } = d;
    const t = (ar: string, en: string) => (d.isAr ? ar : en);
    card(d, t('التأثير الكهروضوئي', 'Photoelectric effect'));
    const E = H_EV * m.freq * 0.1;
    const ke = Math.max(0, E - m.workFn);
    const emits = ke > 0;
    // Left: metal plate with incoming light. Right: electrons leaving.
    const plateX = w * 0.3;
    const top = h * 0.26;
    const bot = h * 0.62;
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(plateX, top, 18, bot - top);
    label(ctx, t('المعدن', 'Metal'), plateX + 9, top - 8, { size: 12, color: K.sub, align: 'center' });
    // Light (wavy arrows), colour by frequency, intensity sets how many.
    const rgb = m.freq >= 8 ? K.violet : m.freq >= 6 ? K.blue : K.red;
    const n = Math.round(2 + (m.intensity / 100) * 4);
    for (let i = 0; i < n; i++) {
      const y = top + ((i + 0.5) * (bot - top)) / n;
      seg(ctx, [[w * 0.06, y], [plateX - 4, y]], rgb, 2);
    }
    label(ctx, t('ضوء', 'Light'), w * 0.12, top - 8, { size: 12, color: rgb, align: 'center', weight: 700 });
    // Electrons as dots.
    for (const e of m.electrons) {
      const x = plateX + 22 + e.x * (w * 0.4);
      dot(ctx, x, top + e.y * (bot - top), 3.5, K.blue);
    }
    // Energy diagram on the right.
    const ex = w * 0.62;
    const ew = w * 0.3;
    const yTop = h * 0.26;
    const yBot = h * 0.62;
    const maxE = 6;
    const Y = (e: number) => yBot - (clamp(e, 0, maxE) / maxE) * (yBot - yTop);
    seg(ctx, [[ex, Y(0)], [ex + ew, Y(0)]], K.ink, 2);
    label(ctx, t('الصفر', '0 eV'), ex - 6, Y(0) + 4, { size: 11, color: K.sub, align: 'right' });
    seg(ctx, [[ex, Y(m.workFn)], [ex + ew, Y(m.workFn)]], K.amber, 2, [5, 4]);
    label(ctx, t(`دالة الشغل ${fmt(m.workFn, 2)} eV`, `Work function ${fmt(m.workFn, 2)} eV`), ex + ew / 2, Y(m.workFn) - 6, { size: 11, color: K.amber, align: 'center', weight: 700 });
    seg(ctx, [[ex + ew * 0.35, Y(m.workFn)], [ex + ew * 0.35, Y(E)]], K.violet, 2.5);
    dot(ctx, ex + ew * 0.35, Y(E), 3, K.violet);
    label(ctx, t(`طاقة الفوتون ${fmt(E, 2)} eV`, `Photon ${fmt(E, 2)} eV`), ex + ew * 0.35 + 8, Y(E) - 4, { size: 11, color: K.violet, align: 'left', weight: 700 });
    label(ctx, t('مستوى الطاقة (eV)', 'Energy level (eV)'), ex + ew / 2, yBot + 20, { size: 12, color: K.sub, align: 'center' });
    label(ctx, emits ? t('تتحرر إلكترونات', 'Electrons are emitted') : t('لا تتحرر إلكترونات: التردد أقل من الحدي', 'No electrons: frequency below threshold'), w / 2, h - 16, { size: 12, color: emits ? K.green : K.red, align: 'center', weight: 700 });
  },
} satisfies SimModule;
