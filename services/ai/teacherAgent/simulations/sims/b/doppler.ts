import type { DrawCtx, Params, SimModel, SimModule } from '../../types';
import { card, clamp, K, dot, fmt, label, ro, seg } from './kit';
import { num } from '../util';

const C = 340;
const EMIT_EVERY = 0.35;

interface DP extends SimModel {
  t: number;
  v: number;
  f: number;
  src: number;
  fronts: { x: number; y: number; born: number }[];
  nextEmit: number;
}

function create(p: Params): SimModel {
  const v = clamp(num(p, 'speed', 60), 0, 300);
  const f = clamp(num(p, 'freq', 400), 200, 800);
  const m: DP = {
    t: 0,
    v,
    f,
    src: 0,
    fronts: [],
    nextEmit: 0,
    step(dt: number) {
      m.t += dt;
      m.src += v * dt;
      if (m.t >= m.nextEmit) {
        m.fronts.push({ x: m.src, y: 0, born: m.t });
        m.nextEmit += EMIT_EVERY;
      }
      // Drop fronts that have left the picture.
      m.fronts = m.fronts.filter((fr) => (m.t - fr.born) * C * 0.25 < 150);
    },
    readouts() {
      const fa = (f * C) / (C - v);
      const fb = (f * C) / (C + v);
      return [
        ro('mach', 'عدد ماخ (v ÷ 340)', 'Mach number (v ÷ 340)', v / C, '', 2),
        ro('ahead', 'التردد أمام المصدر', 'Frequency ahead', v < C ? fa : 0, 'Hz', 0),
        ro('behind', 'التردد خلف المصدر', 'Frequency behind', fb, 'Hz', 0),
        ro('shift', 'فرق التردد', 'Frequency difference', v < C ? fa - fb : 0, 'Hz', 0),
      ];
    },
  };
  return m;
}

export default {
  animated: true,
  create,
  draw(d: DrawCtx, model: SimModel) {
    const m = model as DP;
    const { ctx, w, h } = d;
    const t = (ar: string, en: string) => (d.isAr ? ar : en);
    card(d, t('تأثير دوبلر', 'Doppler effect'));
    const cy = h * 0.5;
    const scale = 0.25; // px per metre, the same for source motion and wave travel
    const ox = w * 0.5 - 40;
    // Listener on the left: a small marker.
    dot(ctx, 70, cy, 7, K.ink, '#ffffff');
    label(ctx, t('المستمع', 'Listener'), 70, cy + 26, { size: 12, color: K.sub, align: 'center' });
    // Expanding fronts from the emission points.
    for (const fr of m.fronts) {
      const r = (m.t - fr.born) * C * scale;
      const x = ox + (fr.x - m.src) * scale;
      ctx.save();
      ctx.strokeStyle = K.blue;
      ctx.globalAlpha = Math.max(0.12, 1 - r / 150);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, cy, Math.max(1, r), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    // Moving source (red) at the centre of the fronts.
    const sx = ox;
    dot(ctx, sx, cy, 9, K.red, '#ffffff');
    if (m.v > 0) seg(ctx, [[sx + 14, cy - 18], [sx + 14 + 40, cy - 18]], K.red, 2.5);
    label(ctx, t(`المصدر ${fmt(m.v, 0)} م/ث`, `Source ${fmt(m.v, 0)} m/s`), sx, cy - 30, { size: 12, color: K.red, align: 'center', weight: 700 });
    if (m.v >= C) label(ctx, t('أسرع من الصوت: موجة صدمة', 'Faster than sound: shock wave'), w / 2, h - 34, { size: 13, color: K.red, align: 'center' });
    label(ctx, t('الترددات تزيد أمام المصدر وتقل خلفه', 'Pitch rises ahead of the source and falls behind it'), w / 2, h - 14, { size: 12, color: K.sub, align: 'center' });
  },
} satisfies SimModule;
