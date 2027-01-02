import type { DrawCtx, Params, SimModel, SimModule } from '../../types';
import { card, cardLayout, clamp, K, ro, pick, dot, seg } from './kit';
import { num } from '../util';

const E0 = 1.1; // Zn/Cu standard cell voltage (V)

function cellV(zn: number, cu: number): number {
  return E0 - (0.0592 / 2) * Math.log10(zn / cu);
}

function read(p: Params) {
  return { zn: clamp(num(p, 'zn', 1), 0.01, 2), cu: clamp(num(p, 'cu', 1), 0.01, 2) };
}

interface GC extends SimModel {
  t: number;
}

function create(p: Params): GC {
  const v = read(p);
  const m: GC = {
    t: 0,
    step(dt: number) {
      m.t += dt;
    },
    readouts() {
      return [
        ro('E', 'جهد الخلية الآن', 'Cell voltage now', cellV(v.zn, v.cu), 'V', 3),
        ro('E0', 'الجهد القياسي', 'Standard cell voltage', E0, 'V', 2),
        ro('Q', 'نسبة Zn²⁺ / Cu²⁺', 'Zn²⁺ / Cu²⁺ ratio', v.zn / v.cu, '', 2),
      ];
    },
  };
  return m;
}

export default {
  animated: true,
  create,
  draw(d: DrawCtx, model: SimModel, params: Params) {
    const m = model as GC;
    const { ctx, w, h } = d;
    const t = pick(d);
    const v = read(params);
    card(d, t('الخلية الجلفانية: زنك ونحاس', 'Galvanic cell: zinc and copper'));
    const L = cardLayout(d);
    const xZn = w * 0.25;
    const xCu = w * 0.75;
    const wireY = 66;
    const solTop = 150;
    const solBot = h - 60;
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(xZn - 60, solTop, 120, solBot - solTop);
    const a = 0.1 + 0.6 * clamp(v.cu / 2, 0, 1);
    ctx.fillStyle = `rgba(59,130,246,${a.toFixed(2)})`;
    ctx.fillRect(xCu - 60, solTop, 120, solBot - solTop);
    ctx.strokeStyle = K.sub;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(xZn - 60, solTop, 120, solBot - solTop);
    ctx.strokeRect(xCu - 60, solTop, 120, solBot - solTop);
    // Electrodes: zinc (anode) and copper (cathode).
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(xZn - 5, 112, 10, 130);
    ctx.fillStyle = '#b45309';
    ctx.fillRect(xCu - 5, 112, 10, 130);
    // Wire and salt bridge.
    seg(ctx, [[xZn, 112], [xZn, wireY], [xCu, wireY], [xCu, 112]], K.sub, 2);
    seg(ctx, [[xZn + 60, solTop + 20], [w / 2, solTop - 40], [xCu - 60, solTop + 20]], K.amber, 6);
    // Electrons moving from the zinc (anode) to the copper (cathode).
    for (let i = 0; i < 6; i++) {
      const ph = (m.t * 0.25 + i / 6) % 1;
      dot(ctx, xZn + ph * (xCu - xZn), wireY, 4, K.amber);
    }
    L.text(`E = ${cellV(v.zn, v.cu).toFixed(2)} V`, w / 2, wireY - 14, { align: 'center', size: 13, weight: 700, color: K.violet });
    // Captions sit under each beaker, clear of the electrodes.
    L.text(`Zn²⁺ ${v.zn.toFixed(2)} M`, xZn, solBot + 14, { align: 'center', size: 11, color: K.sub, maxW: 130 });
    L.text(`Cu²⁺ ${v.cu.toFixed(2)} M`, xCu, solBot + 14, { align: 'center', size: 11, color: K.sub, maxW: 130 });
    L.text(t('أنود: Zn → Zn²⁺ + 2e⁻', 'Anode: Zn → Zn²⁺ + 2e⁻'), xZn, solBot + 31, { align: 'center', size: 11, maxW: 140 });
    L.text(t('كاثود: Cu²⁺ + 2e⁻ → Cu', 'Cathode: Cu²⁺ + 2e⁻ → Cu'), xCu, solBot + 31, { align: 'center', size: 11, maxW: 140 });
  },
} satisfies SimModule;
