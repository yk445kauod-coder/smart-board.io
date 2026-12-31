import type { DrawCtx, Params, Readout, SimModel, SimModule } from '../types';
import { arrow, clear, fitMapper, line, text } from '../core/draw';
import { COLORS, finite, num } from './util';

/** Thin lens: 1/f = 1/u + 1/v, object at x = -u, lens at x = 0, magnification m = -v/u. */
interface OpticsModel extends SimModel {
  f: number;
  u: number;
  h: number;
  t: number;
  imageDistance(): number;
  magnification(): number;
}

function create(p: Params): SimModel {
  const f = Math.max(2, num(p, 'focal', 10));
  const u = Math.max(1, num(p, 'objectDistance', 25));
  const h = Math.max(0.5, num(p, 'objectHeight', 3));
  const m: OpticsModel = {
    f,
    u,
    h,
    t: 0,
    imageDistance() {
      const d = 1 / m.f - 1 / m.u;
      return Math.abs(d) < 1e-9 ? Number.POSITIVE_INFINITY : 1 / d;
    },
    magnification() {
      const v = m.imageDistance();
      return Number.isFinite(v) ? -v / m.u : 0;
    },
    step(dt: number) {
      m.t += dt;
    },
    readouts(): Readout[] {
      return [
        { key: 'v', label: { ar: 'بعد الصورة', en: 'Image distance' }, value: finite(m.imageDistance(), 0), unit: 'cm', digits: 1 },
        { key: 'mag', label: { ar: 'التكبير', en: 'Magnification' }, value: m.magnification(), digits: 2 },
      ];
    },
  };
  return m;
}

export default {
  animated: true,
  create,
  draw(d: DrawCtx, model: SimModel) {
    const o = model as OpticsModel;
    const { ctx, w, h, isAr } = d;
    clear(ctx, w, h);
    const { X, Y } = fitMapper(w, h, -40, 40, -16, 16, 28);
    const tipX = -o.u;
    const tipY = o.h;
    line(ctx, [[X(-40), Y(0)], [X(40), Y(0)]], 'rgba(71,85,105,0.5)', 1.5);
    line(ctx, [[X(0), Y(-15)], [X(0), Y(15)]], COLORS.accent, 3);
    for (const fx of [o.f, -o.f]) {
      ctx.beginPath();
      ctx.arc(X(fx), Y(0), 4, 0, Math.PI * 2);
      ctx.fillStyle = COLORS.muted;
      ctx.fill();
      text(ctx, isAr ? 'ب' : 'F', X(fx), Y(0) + 14, { size: 12, align: 'center', color: COLORS.muted });
    }
    // Principal rays: parallel then through the far focus; through the centre; through the near focus.
    const rays: Array<Array<[number, number]>> = [
      [[tipX, tipY], [0, tipY], [40, tipY * (1 - 40 / o.f)]],
      [[tipX, tipY], [40, (-tipY * 40) / o.u]],
    ];
    if (Math.abs(o.u - o.f) > 1e-6) {
      const s = o.u / (o.u - o.f);
      rays.push([[tipX, tipY], [0, tipY * (1 - s)], [40, tipY * (1 - s)]]);
    }
    for (const pts of rays) {
      line(ctx, pts.map(([x, y]): [number, number] => [X(x), Y(y)]), '#f59e0b', 1.6);
    }
    // A bead on the first ray and the centre ray shows light travelling from the object.
    const frac = (o.t * 0.35) % 1;
    for (const [x, y] of [[tipX + frac * -tipX, tipY], [tipX + frac * -tipX, tipY * (1 - frac)]] as Array<[number, number]>) {
      ctx.beginPath();
      ctx.arc(X(x), Y(y), 3.5, 0, Math.PI * 2);
      ctx.fillStyle = '#f59e0b';
      ctx.fill();
    }
    const v = o.imageDistance();
    const mag = o.magnification();
    const real = v > 0;
    if (Number.isFinite(v)) {
      if (real) arrow(ctx, X(v), Y(0), X(v), Y(mag * tipY), COLORS.warm, 3);
      else line(ctx, [[X(v), Y(0)], [X(v), Y(mag * tipY)]], COLORS.warm, 2.5, [6, 4]);
    }
    arrow(ctx, X(tipX), Y(0), X(tipX), Y(tipY), COLORS.ink, 3);
    const kind = !Number.isFinite(v)
      ? (isAr ? 'الصورة في اللانهاية' : 'Image at infinity')
      : `${real ? (isAr ? 'صورة حقيقية' : 'Real image') : (isAr ? 'صورة خيالية' : 'Virtual image')} ${mag < 0 ? (isAr ? 'مقلوبة' : 'inverted') : (isAr ? 'معتدلة' : 'upright')}`;
    text(ctx, kind, isAr ? w - 14 : 14, 16, { size: 14, align: isAr ? 'right' : 'left', color: COLORS.ink });
  },
} satisfies SimModule;
