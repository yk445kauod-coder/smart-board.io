import type { DrawCtx, Params, SimModel, SimModule } from '../../types';
import { card, clamp, K, fmt, label, plot, ro, seg, wavelengthRGB } from './kit';
import { num } from '../util';

const D_CM = 100; // screen distance, 1 m

function intensity(yCm: number, aUm: number, lamUm: number): number {
  const theta = Math.atan(yCm / D_CM);
  const beta = (Math.PI * aUm * Math.sin(theta)) / lamUm;
  if (Math.abs(beta) < 1e-9) return 1;
  const s = Math.sin(beta) / beta;
  return s * s;
}

function create(p: Params): SimModel {
  const a = clamp(num(p, 'width', 20), 5, 60);
  const wl = clamp(num(p, 'wavelength', 550), 400, 700);
  const lam = wl / 1000;
  const ratio = lam / a;
  const y1Cm = ratio < 1 ? D_CM * Math.tan(Math.asin(ratio)) : 0;
  const m: SimModel = {
    step() {
      // Static picture: nothing moves, the readouts change with the sliders.
    },
    readouts() {
      return [
        ro('a', 'عرض الشق ÷ الطول الموجي', 'Slit width ÷ wavelength', a / lam, '', 1),
        ro('y1', 'موضع أول نقطة مظلمة', 'First dark fringe position', y1Cm * 10, 'mm', 1),
        ro('band', 'عرض الهدب المركزي', 'Central bright band width', 2 * y1Cm * 10, 'mm', 1),
        ro('theta', 'زاوية أول نقطة مظلمة', 'First minimum angle', ratio < 1 ? (Math.asin(ratio) * 180) / Math.PI : 90, '°', 2),
      ];
    },
  };
  return m;
}

export default {
  animated: false,
  create,
  draw(d: DrawCtx, _model: SimModel, params: Params) {
    const a = clamp(num(params, 'width', 20), 5, 60);
    const wl = clamp(num(params, 'wavelength', 550), 400, 700);
    const lam = wl / 1000;
    const { ctx, w, h } = d;
    const t = (ar: string, en: string) => (d.isAr ? ar : en);
    card(d, t('حيود الضوء عبر شق واحد', 'Single-slit diffraction'));
    const yr: [number, number] = [-5, 5];
    const box: [number, number, number, number] = [70, h * 0.56, w - 34, h - 78];
    // The screen: one column per pixel, brightness from the intensity formula.
    const sx0 = 70;
    const sx1 = w - 34;
    const sy0 = 62;
    const sy1 = h * 0.5 - 8;
    const col = wavelengthRGB(wl);
    for (let x = sx0; x < sx1; x++) {
      const yCm = yr[0] + ((x - sx0) / (sx1 - sx0)) * (yr[1] - yr[0]);
      ctx.globalAlpha = intensity(yCm, a, lam);
      ctx.fillStyle = col;
      ctx.fillRect(x, sy0, 1.5, sy1 - sy0);
    }
    ctx.globalAlpha = 1;
    ctx.strokeStyle = K.faint;
    ctx.strokeRect(sx0, sy0, sx1 - sx0, sy1 - sy0);
    // Graph of intensity against screen position.
    const pl = plot(ctx, box, yr, [0, 1], t('الموضع على الشاشة (سم)', 'Position on screen (cm)'), t('الشدة', 'Intensity'));
    const pts: number[][] = [];
    for (let i = 0; i <= 300; i++) {
      const yCm = yr[0] + (i / 300) * (yr[1] - yr[0]);
      pts.push([pl.X(yCm), pl.Y(intensity(yCm, a, lam))]);
    }
    seg(ctx, pts, K.blue, 2.5);
    label(ctx, t(`الشق ${fmt(a, 0)} µm، λ = ${fmt(wl, 0)} nm`, `Slit ${fmt(a, 0)} µm, λ = ${fmt(wl, 0)} nm`), w / 2, h - 30, { size: 12, color: K.sub, align: 'center' });
  },
} satisfies SimModule;
