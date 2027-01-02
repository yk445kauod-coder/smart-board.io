import type { DrawCtx, Params, SimModel, SimModule } from '../../types';
import { card, clamp, K, label, ro, pick, rr } from './kit';
import { num } from '../util';

function read(p: Params) {
  return { mass: clamp(num(p, 'mass', 100), 10, 500), volume: clamp(num(p, 'volume', 100), 10, 300) };
}

function create(p: Params): SimModel {
  const v = read(p);
  const rho = v.mass / v.volume;
  return {
    step() {
      /* static */
    },
    readouts() {
      return [
        ro('rho', 'الكثافة = الكتلة ÷ الحجم', 'Density = mass ÷ volume', rho, 'g/cm³', 2),
        ro('sub', 'النسبة المغمورة في الماء', 'Share under water', rho >= 1 ? 100 : rho * 100, '%', 0),
        ro('float', 'يطفو؟ (1 = نعم)', 'Floats? (1 = yes)', rho < 1 ? 1 : 0, '', 0),
      ];
    },
  };
}

export default {
  animated: false,
  create,
  draw(d: DrawCtx, _model: SimModel, params: Params) {
    const { ctx, w, h } = d;
    const t = pick(d);
    const v = read(params);
    card(d, t('الكثافة: كتلة في الماء', 'Density: a block in water'));
    const rho = v.mass / v.volume;
    const tankX = w * 0.12;
    const tankW = w * 0.76;
    const tankTop = 84;
    const tankBot = h - 56;
    const waterTop = tankTop + 60;
    ctx.fillStyle = 'rgba(147,197,253,0.55)';
    ctx.fillRect(tankX, waterTop, tankW, tankBot - waterTop);
    ctx.strokeStyle = K.sub;
    ctx.lineWidth = 2;
    ctx.strokeRect(tankX, tankTop, tankW, tankBot - tankTop);
    const bh = 40 + ((v.volume - 10) / 290) * 90;
    const bw = 90;
    const bx = w / 2 - bw / 2;
    const sub = rho >= 1 ? 1 : rho;
    const top = rho >= 1 ? tankBot - 4 - bh : waterTop + sub * bh - bh;
    rr(ctx, bx, top, bw, bh, 6);
    ctx.fillStyle = K.amber;
    ctx.fill();
    label(ctx, `ρ = ${rho.toFixed(2)} g/cm³`, w / 2, tankTop - 14, { size: 13, weight: 700, align: 'center', color: K.violet });
    label(ctx, rho < 1 ? t('يطفو (أقل من كثافة الماء 1)', 'Floats (less dense than water, 1)') : t('يغرق (أكبر من كثافة الماء 1)', 'Sinks (denser than water, 1)'), w / 2, h - 30, { size: 12, color: K.sub, align: 'center' });
    label(ctx, t(`الكتلة ${v.mass.toFixed(0)} g، الحجم ${v.volume.toFixed(0)} cm³`, `Mass ${v.mass.toFixed(0)} g, volume ${v.volume.toFixed(0)} cm³`), w / 2, h - 12, { size: 11, color: K.sub, align: 'center' });
  },
} satisfies SimModule;
