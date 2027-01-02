import type { DrawCtx, Params, SimModel, SimModule } from '../../types';
import { card, clamp, K, label, ro, pick, rr } from './kit';
import { num } from '../util';

const ORDER: Array<{ name: string; cap: number }> = [
  { name: '1s', cap: 2 }, { name: '2s', cap: 2 }, { name: '2p', cap: 6 }, { name: '3s', cap: 2 },
  { name: '3p', cap: 6 }, { name: '4s', cap: 2 }, { name: '3d', cap: 10 }, { name: '4p', cap: 6 },
];

/** Occupancy per subshell with the two common exceptions (Cr, Cu). */
export function occupancy(z: number): number[] {
  let left = z;
  const occ = ORDER.map((s) => {
    const n = Math.min(s.cap, left);
    left -= n;
    return n;
  });
  if (z === 24 || z === 29) {
    const i4s = 5;
    const i3d = 6;
    const d = z === 24 ? 5 : 10;
    occ[i4s] = 1;
    occ[i3d] = d;
  }
  return occ;
}

/** Unpaired electrons, using Hund's rule (one per orbital before pairing). */
export function unpaired(o: number, cap: number): number {
  const orb = cap / 2;
  return o <= orb ? o : 2 * orb - o;
}

function read(p: Params) {
  return { z: Math.round(clamp(num(p, 'z', 8), 1, 30)) };
}

function create(p: Params): SimModel {
  const v = read(p);
  const occ = occupancy(v.z);
  const m: SimModel = {
    step() {
      /* static model */
    },
    readouts() {
      const un = ORDER.reduce((a, s, i) => a + unpaired(occ[i] ?? 0, s.cap), 0);
      const outer = ORDER.reduce((a, s, i) => (s.name.startsWith('3') || s.name.startsWith('4') ? a + (occ[i] ?? 0) : a), 0);
      return [
        ro('z', 'عدد الإلكترونات', 'Electrons', v.z, '', 0),
        ro('unp', 'الإلكترونات المفردة', 'Unpaired electrons', un, '', 0),
        ro('val', 'إلكترونات آخر قشرة (تقريبا)', 'Electrons in outer shell (approx.)', outer, '', 0),
      ];
    },
  };
  return m;
}

function configText(z: number): string {
  const occ = occupancy(z);
  return ORDER.map((s, i) => (occ[i] ?? 0) > 0 ? `${s.name}${occ[i]}` : '').filter(Boolean).join(' ');
}

export default {
  animated: false,
  create,
  draw(d: DrawCtx, _model: SimModel, params: Params) {
    const { ctx, w, h } = d;
    const t = pick(d);
    const v = read(params);
    card(d, t('ترتيب الإلكترونات في الأوربيتالات', 'Electron filling of orbitals'));
    const occ = occupancy(v.z);
    const rows = ORDER.length;
    const top = 70;
    const rowH = Math.min(46, (h - 150) / rows);
    const bx = w * 0.3;
    const boxW = 26;
    ORDER.forEach((s, i) => {
      const y = top + i * rowH;
      const orb = s.cap / 2;
      label(ctx, s.name, d.isAr ? w - 30 : 30, y + rowH / 2, { size: 13, weight: 700, align: d.isAr ? 'right' : 'left' });
      const o = occ[i] ?? 0;
      // Hund order: first one electron in every orbital (up), then the pairs (down).
      const ups = Math.min(o, orb);
      const downs = Math.max(0, o - orb);
      for (let k = 0; k < orb; k++) {
        const x = bx + k * (boxW + 6);
        ctx.fillStyle = K.bg;
        rr(ctx, x, y + 6, boxW, rowH - 12, 4);
        ctx.fill();
        ctx.strokeStyle = K.faint;
        ctx.lineWidth = 1;
        ctx.stroke();
        if (k < ups) drawArrow(ctx, x + boxW * 0.3, y + rowH - 10, y + 12, K.blue);
        if (k < downs) drawArrow(ctx, x + boxW * 0.7, y + rowH - 10, y + 12, K.red, true);
      }
    });
    label(ctx, t(`Z = ${v.z}`, `Z = ${v.z}`), w / 2, h - 60, { size: 14, weight: 700, align: 'center', color: K.violet });
    label(ctx, configText(v.z), w / 2, h - 36, { size: 12, color: K.ink, align: 'center' });
    label(ctx, t('سهم لأعلى = إلكترون، سهم لأسفل = زوج (ترتيب هوند)', 'Up arrow = electron, down = paired (Hund order)'), w / 2, h - 16, { size: 10, color: K.sub, align: 'center' });
  },
} satisfies SimModule;

function drawArrow(ctx: CanvasRenderingContext2D, x: number, y0: number, y1: number, color: string, down = false): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x, y0);
  ctx.lineTo(x, y1);
  ctx.stroke();
  const tip = down ? y0 : y1;
  const dir = down ? -1 : 1;
  ctx.beginPath();
  ctx.moveTo(x, tip);
  ctx.lineTo(x - 4, tip + dir * 6);
  ctx.lineTo(x + 4, tip + dir * 6);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}
