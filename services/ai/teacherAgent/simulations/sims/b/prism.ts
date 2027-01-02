import type { DrawCtx, Params, SimModel, SimModule } from '../../types';
import { card, clamp, K, dot, fmt, label, ro, seg, wavelengthRGB } from './kit';
import { num } from '../util';

type V2 = [number, number];

// Cauchy-style index: n(λ) = 1.5 + 0.0065 / λ², λ in µm.
function indexAt(nm: number): number {
  const um = nm / 1000;
  return 1.5 + 0.0065 / (um * um);
}

const WAVELENGTHS = [700, 640, 590, 550, 510, 470, 420];

function norm(v: V2): V2 {
  const l = Math.hypot(v[0], v[1]) || 1;
  return [v[0] / l, v[1] / l];
}

// Vector form of Snell's law. N points toward the incoming side; d is the unit travel direction.
function refract(d: V2, N: V2, eta: number): V2 | null {
  const cosI = -(d[0] * N[0] + d[1] * N[1]);
  const k = 1 - eta * eta * (1 - cosI * cosI);
  if (k < 0) return null;
  const s = eta * cosI - Math.sqrt(k);
  return norm([eta * d[0] + s * N[0], eta * d[1] + s * N[1]]);
}

// Trace one ray through an apex-up isosceles prism. Returns exit direction and exit point, or null on TIR.
function trace(apexDeg: number, incDeg: number, n: number, ax: number, ay: number, len: number) {
  const a = (apexDeg * Math.PI) / 360;
  const dirL: V2 = [-Math.sin(a), Math.cos(a)];
  const dirR: V2 = [Math.sin(a), Math.cos(a)];
  const nL: V2 = [-Math.cos(a), -Math.sin(a)];
  const nR: V2 = [Math.cos(a), -Math.sin(a)];
  const Q1: V2 = [ax + dirL[0] * len * 0.5, ay + dirL[1] * len * 0.5];
  const i1 = (incDeg * Math.PI) / 180;
  // Incoming travel direction: into the prism, rotated from the inward normal by the incidence angle.
  const inward: V2 = [-nL[0], -nL[1]];
  const d0: V2 = [
    inward[0] * Math.cos(i1) - inward[1] * Math.sin(i1),
    inward[0] * Math.sin(i1) + inward[1] * Math.cos(i1),
  ];
  const t1 = refract(d0, nL, 1 / n);
  if (!t1) return null;
  // Hit the right face: intersect Q1 + s*t1 with the line through apex along dirR.
  const dot2 = (u: V2, v: V2) => u[0] * v[1] - u[1] * v[0];
  const rel: V2 = [Q1[0] - ax, Q1[1] - ay];
  const denom = dot2(t1, dirR);
  const s = denom === 0 ? 0 : dot2(rel, dirR) / denom * -1;
  const hit: V2 = [Q1[0] + t1[0] * s, Q1[1] + t1[1] * s];
  const N2: V2 = [-nR[0], -nR[1]];
  const e = refract(t1, N2, n);
  return { d0, Q1, hit, exit: e, incoming: d0 };
}

function create(p: Params): SimModel {
  const apex = clamp(num(p, 'apex', 60), 30, 70);
  const inc = clamp(num(p, 'incidence', 50), 20, 70);
  const n550 = indexAt(550);
  const r = trace(apex, inc, n550, 0, 0, 1);
  const deviation = r && r.exit ? (Math.acos(clamp(r.incoming[0] * r.exit[0] + r.incoming[1] * r.exit[1], -1, 1)) * 180) / Math.PI : null;
  const spread = (() => {
    const v = trace(apex, inc, indexAt(400), 0, 0, 1);
    const rd = trace(apex, inc, indexAt(700), 0, 0, 1);
    if (!v?.exit || !rd?.exit) return null;
    const dv = (Math.acos(clamp(v.incoming[0] * v.exit[0] + v.incoming[1] * v.exit[1], -1, 1)) * 180) / Math.PI;
    const dr = (Math.acos(clamp(rd.incoming[0] * rd.exit[0] + rd.incoming[1] * rd.exit[1], -1, 1)) * 180) / Math.PI;
    return Math.abs(dv - dr);
  })();
  return {
    step() {
      // Static diagram.
    },
    readouts() {
      return [
        ro('n', 'معامل الانكسار (550 نانومتر)', 'Refractive index (550 nm)', n550, '', 3),
        ro('dev', 'زاوية الانحراف (550 نانومتر)', 'Deviation (550 nm)', deviation ?? 0, '°', 1),
        ro('spread', 'تفرّق الألوان (بنفسجي − أحمر)', 'Colour spread (violet − red)', spread ?? 0, '°', 2),
        ro('status', 'الشعاع يخرج؟ (1 = نعم)', 'Light exits? (1 = yes)', r && r.exit ? 1 : 0, '', 0),
      ];
    },
  };
}

export default {
  animated: false,
  create,
  draw(d: DrawCtx, _model: SimModel, params: Params) {
    const apex = clamp(num(params, 'apex', 60), 30, 70);
    const inc = clamp(num(params, 'incidence', 50), 20, 70);
    const { ctx, w, h } = d;
    const t = (ar: string, en: string) => (d.isAr ? ar : en);
    card(d, t('المنشور الزجاجي وتفرّق الضوء', 'Glass prism and dispersion'));
    const len = Math.min(w, h) * 0.5;
    const ax = w * 0.5;
    const ay = h * 0.22;
    const a = (apex * Math.PI) / 360;
    // Prism body.
    const B: V2 = [ax - Math.sin(a) * len, ay + Math.cos(a) * len];
    const C: V2 = [ax + Math.sin(a) * len, ay + Math.cos(a) * len];
    ctx.fillStyle = 'rgba(224,242,254,0.9)';
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(C[0], C[1]);
    ctx.lineTo(B[0], B[1]);
    ctx.closePath();
    ctx.fill();
    seg(ctx, [[ax, ay], C, B, [ax, ay]], K.sub, 1.5);
    let last: 0 | 1 = 1;
    for (const wl of WAVELENGTHS) {
      const r = trace(apex, inc, indexAt(wl), ax, ay, len);
      if (!r) {
        last = 0;
        continue;
      }
      const col = wavelengthRGB(wl);
      const start: V2 = [r.Q1[0] - r.incoming[0] * 140, r.Q1[1] - r.incoming[1] * 140];
      seg(ctx, [start, r.Q1, r.hit], col, 2.5);
      if (r.exit) seg(ctx, [r.hit, [r.hit[0] + r.exit[0] * 260, r.hit[1] + r.exit[1] * 260]], col, 2.5);
    }
    if (last === 0) label(ctx, t('انعكاس كلي داخل المنشور', 'Total internal reflection inside the prism'), w / 2, h - 60, { size: 13, color: K.red, align: 'center' });
    dot(ctx, ax, ay, 3, K.ink);
    label(ctx, t('ألوان الطيف من الأحمر للبنفسجي', 'Spectrum from red to violet'), w / 2, h - 36, { size: 12, color: K.sub, align: 'center' });
    label(ctx, t(`زاوية الرأس ${fmt(apex, 0)}°  ·  زاوية السقوط ${fmt(inc, 0)}°`, `Apex ${fmt(apex, 0)}°  ·  incidence ${fmt(inc, 0)}°`), w / 2, h - 16, { size: 12, color: K.sub, align: 'center' });
  },
} satisfies SimModule;
