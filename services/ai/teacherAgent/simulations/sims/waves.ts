import type { DrawCtx, Params, SimModel, SimModule } from '../types';
import { clear } from '../core/draw';
import { num, COLORS } from './util';

// Off-screen buffer, reused between frames. The image is computed on a coarse grid and scaled up.
let buffer: HTMLCanvasElement | null = null;
const WAVE_SPEED = 2;

function create(): SimModel {
  return { step() {}, readouts: () => [] };
}

export default {
  animated: true,
  create,
  draw(d: DrawCtx, _model: SimModel, params: Params, time: number) {
    const { ctx, w, h } = d;
    clear(ctx, w, h);
    const f = num(params, 'frequency', 1.5);
    const sep = num(params, 'separation', 2);
    const gw = Math.max(40, Math.floor(w / 4));
    const gh = Math.max(30, Math.floor(h / 4));
    if (!buffer) buffer = document.createElement('canvas');
    buffer.width = gw;
    buffer.height = gh;
    const bctx = buffer.getContext('2d');
    if (!bctx) return;
    const img = bctx.createImageData(gw, gh);
    const k = (2 * Math.PI * f) / WAVE_SPEED;
    const omegaT = 2 * Math.PI * f * time;
    for (let j = 0; j < gh; j++) {
      const Y = (j / gh) * 9 - 4.5;
      for (let i = 0; i < gw; i++) {
        const X = (i / gw) * 12 - 6;
        const r1 = Math.hypot(X + sep / 2, Y);
        const r2 = Math.hypot(X - sep / 2, Y);
        const v = (Math.cos(k * r1 - omegaT) + Math.cos(k * r2 - omegaT)) / 2;
        const o = (j * gw + i) * 4;
        img.data[o] = 128 + 120 * v;
        img.data[o + 1] = 128 + 20 * Math.abs(v);
        img.data[o + 2] = 128 - 120 * v;
        img.data[o + 3] = 255;
      }
    }
    bctx.putImageData(img, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(buffer, 0, 0, w, h);
    const sx1 = w / 2 - (sep / 2 / 12) * w;
    const sx2 = w / 2 + (sep / 2 / 12) * w;
    const sy = h / 2;
    for (const sx of [sx1, sx2]) {
      ctx.beginPath();
      ctx.arc(sx, sy, 6, 0, Math.PI * 2);
      ctx.fillStyle = COLORS.ink;
      ctx.fill();
    }
  },
} satisfies SimModule;
