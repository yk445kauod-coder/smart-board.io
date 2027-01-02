import type { DrawCtx, Params, SimModel, SimModule } from '../../types';
import { card, clamp, K, dot, fmt, label, ro, seg } from './kit';
import { flag, num } from '../util';

interface MirrorCalc {
  f: number;
  do_: number;
  di: number | null;
  m: number | null;
}

function calc(p: Params): MirrorCalc {
  const focal = clamp(num(p, 'focal', 12), 5, 30);
  const convex = flag(p, 'convex', false);
  const f = convex ? -focal : focal;
  const do_ = clamp(num(p, 'objectDistance', 25), 5, 50);
  if (Math.abs(do_ - focal) < 0.05) return { f, do_, di: null, m: null };
  // Mirror equation: 1/f = 1/do + 1/di, so di = 1 / (1/f - 1/do).
  const di = 1 / (1 / f - 1 / do_);
  return { f, do_, di, m: -di / do_ };
}

function create(p: Params): SimModel {
  const c = calc(p);
  return {
    step() {
      // Static ray diagram.
    },
    readouts() {
      const real = c.di !== null && c.di > 0;
      return [
        ro('f', 'البعد البؤري', 'Focal length', c.f, 'cm', 1),
        ro('di', 'بعد الصورة', 'Image distance', c.di ?? 0, 'cm', 1),
        ro('m', 'التكبير', 'Magnification', c.m ?? 0, '×', 2),
        ro('type', 'نوع الصورة (1 حقيقية، 0 خيالية)', 'Real image (1) or virtual (0)', real ? 1 : 0, '', 0),
      ];
    },
    bars() {
      const mag = Math.min(3, Math.abs(c.m ?? 0));
      return [{ key: 'mag', label: { ar: 'حجم الصورة', en: 'Image size' }, value: mag, max: 3, color: K.violet }];
    },
  };
}

export default {
  animated: false,
  create,
  draw(d: DrawCtx, _model: SimModel, params: Params) {
    const c = calc(params);
    const { ctx, w, h } = d;
    const t = (ar: string, en: string) => (d.isAr ? ar : en);
    card(d, t('المرايا الكروية', 'Spherical mirrors'));
    const cy = h * 0.5;
    const px = w * 0.72; // mirror pole
    const S = (px - 50) / 62; // pixels per cm
    const mirrorX = px;
    // Optic axis and the mirror surface.
    seg(ctx, [[40, cy], [w - 30, cy]], K.faint, 1, [6, 5]);
    const bulge = c.f > 0 ? -10 : 10;
    seg(ctx, [[mirrorX + bulge, cy - h * 0.3], [mirrorX, cy - h * 0.15], [mirrorX, cy + h * 0.15], [mirrorX + bulge, cy + h * 0.3]], K.ink, 4);
    const F = mirrorX - c.f * S;
    dot(ctx, F, cy, 4, K.amber, '#ffffff');
    label(ctx, 'F', F, cy + 16, { size: 12, color: K.amber, align: 'center', weight: 700 });
    // Object: an upright arrow at distance do to the left.
    const ox = mirrorX - c.do_ * S;
    const oh = h * 0.16;
    seg(ctx, [[ox, cy], [ox, cy - oh]], K.blue, 4);
    dot(ctx, ox, cy - oh, 4, K.blue);
    if (c.di !== null) {
      const ix = mirrorX - c.di * S;
      const ih = (c.m ?? 1) * oh;
      const real = c.di > 0;
      seg(ctx, [[ix, cy], [ix, cy - ih]], real ? K.green : K.green, 4, real ? undefined : [6, 5]);
      // Two rays: parallel to axis (reflects through F) and through the pole.
      const tipY = cy - oh;
      const ray1Mirror = [mirrorX, tipY];
      seg(ctx, [[ox, tipY], ray1Mirror], K.red, 2);
      const extend = (from: number[], to: number[], dash?: number[]) => {
        const k = real ? 1 : 0;
        const dx = (to[0] ?? 0) - (from[0] ?? 0);
        const dy = (to[1] ?? 0) - (from[1] ?? 0);
        seg(ctx, [from, to], K.red, 2, k ? dash : [5, 5]);
        if (!real) seg(ctx, [from, [(from[0] ?? 0) - dx * 0.6, (from[1] ?? 0) - dy * 0.6]], K.red, 2);
      };
      extend(ray1Mirror, [ix, cy - ih], real ? undefined : [5, 5]);
      seg(ctx, [[ox, tipY], [mirrorX, cy]], K.violet, 2);
      seg(ctx, [[mirrorX, cy], [ix, cy - ih]], K.violet, 2, real ? undefined : [5, 5]);
      label(ctx, t(real ? 'صورة حقيقية' : 'صورة خيالية', real ? 'Real image' : 'Virtual image'), ix, cy + 26, { size: 12, color: K.green, align: 'center', weight: 700 });
    } else {
      label(ctx, t('الجسم عند البؤرة: لا صورة (الأشعة متوازية)', 'Object at focus: rays leave parallel, no image'), w / 2, h - 52, { size: 12, color: K.red, align: 'center' });
    }
    label(ctx, t('جسم', 'Object'), ox, cy + 26, { size: 12, color: K.blue, align: 'center', weight: 700 });
    label(ctx, t(`${c.f > 0 ? 'مقعرة' : 'محدبة'}  ·  f = ${fmt(c.f, 1)} سم`, `${c.f > 0 ? 'Concave' : 'Convex'}  ·  f = ${fmt(c.f, 1)} cm`), w / 2, h - 22, { size: 12, color: K.sub, align: 'center' });
  },
} satisfies SimModule;
