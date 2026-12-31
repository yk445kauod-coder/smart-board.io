import { C, SERIES } from './palette';
import { at, badge, drawPath, esc, fade, fsz, grad, hasAr, icon, num, panel, pg, pl, rad, svgDoc, tx } from './svgKit';
import type { GeometryKind } from './types';

interface Pt { x: number; y: number }

const R2 = (p: Pt): string => `${num(p.x)},${num(p.y)}`;

/** Right-angle square at vertex v between directions u1 and u2 (unit-ish vectors). */
function rightMark(v: Pt, u1: Pt, u2: Pt, s = 26): string {
  const a = { x: v.x + u1.x * s, y: v.y + u1.y * s };
  const b = { x: v.x + u2.x * s, y: v.y + u2.y * s };
  const c = { x: a.x + u2.x * s, y: a.y + u2.y * s };
  return pl([a, c, b], C.ink, 3);
}

/** Arc at vertex v between two directions, from angle a0 to a1 (radians), plus its label. */
function angleArc(v: Pt, a0: number, a1: number, r: number, label: string, color: string): string {
  const p0 = { x: v.x + r * Math.cos(a0), y: v.y + r * Math.sin(a0) };
  const p1 = { x: v.x + r * Math.cos(a1), y: v.y + r * Math.sin(a1) };
  const large = Math.abs(a1 - a0) > Math.PI ? 1 : 0;
  const sweep = a1 > a0 ? 1 : 0;
  const mid = (a0 + a1) / 2;
  const lx = v.x + (r + 34) * Math.cos(mid);
  const ly = v.y + (r + 34) * Math.sin(mid) + 8;
  return `<path d="M${R2(p0)} A${num(r)},${num(r)} 0 ${large} ${sweep} ${R2(p1)}" fill="none" stroke="${color}" stroke-width="5"/>`
    + tx(lx, ly, label, { size: 26, fill: color, latin: true, weight: 800 });
}

/** Triangle from three angles (degrees, summing to 180), with the base set to 300 units. */
export function triangleGeometry(angles: number[]): { A: Pt; B: Pt; C: Pt; ok: boolean } {
  const [a, b, c] = angles;
  const ok = [a, b, c].every((x) => x > 0 && x < 180) && Math.abs(a + b + c - 180) < 0.5;
  if (!ok) return { A: { x: 0, y: 0 }, B: { x: 1, y: 0 }, C: { x: 0.5, y: 1 }, ok: false };
  const sinA = Math.sin(rad(a));
  const sinB = Math.sin(rad(b));
  const sinC = Math.sin(rad(c));
  // Side c (AB) opposite C. Scale so AB = 300 units.
  const ab = 300;
  const bc = (ab * sinA) / sinC;
  const ac = (ab * sinB) / sinC;
  const C2 = { x: ac * Math.cos(rad(a)), y: -ac * Math.sin(rad(a)) };
  return { A: { x: 0, y: 0 }, B: { x: ab, y: 0 }, C: C2, ok: bc > 0 };
}

/** Geometry figure: triangle, rectangle, circle, angle, or a solid (cube, prism, cylinder). */
export function renderGeometry(a: { kind: GeometryKind; title?: string; labels: string[]; angles: number[]; right?: boolean }, box: { w: number; h: number }): string {
  let body = panel(box.w, box.h, C.teal) + (a.title ? tx(box.w / 2, 66, a.title, { size: 30, fill: C.ink, weight: 800 }) : '');
  const cx = box.w / 2;
  const cy = box.h / 2 + (a.title ? 30 : 0);
  const lab = (i: number): string => a.labels[i] ?? '';
  if (a.kind === 'triangle') {
    const t = triangleGeometry(a.angles);
    const sx = (p: Pt): Pt => p;
    // Fit into the box, centred.
    const xs = [t.A.x, t.B.x, t.C.x];
    const ys = [t.A.y, t.B.y, t.C.y];
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    const k = Math.min((box.w - 200) / (maxX - minX || 1), (box.h - 220) / (maxY - minY || 1), 1.2);
    const tr = (p: Pt): Pt => sx({ x: cx + (p.x - (minX + maxX) / 2) * k, y: cy + (p.y - (minY + maxY) / 2) * k });
    const A = tr(t.A);
    const B = tr(t.B);
    const Cc = tr(t.C);
    body += fade(pg([A, B, Cc], C.tealLight, `stroke="${C.teal}" stroke-width="7" stroke-linejoin="round"`), 0.3, 0.8);
    const names = ['A', 'B', 'C'];
    const angs = a.angles;
    const verts = [A, B, Cc];
    verts.forEach((v, i) => {
      const other1 = verts[(i + 1) % 3];
      const other2 = verts[(i + 2) % 3];
      const a0 = Math.atan2(other1.y - v.y, other1.x - v.x);
      const a1 = Math.atan2(other2.y - v.y, other2.x - v.x);
      let s0 = a0;
      let s1 = a1;
      if (s1 < s0) s1 += Math.PI * 2;
      const mid = (s0 + s1) / 2;
      if (a.right && i === 2 && Math.abs(angs[2] - 90) < 0.5) {
        body += fade(rightMark(v, { x: Math.cos(a0), y: Math.sin(a0) }, { x: Math.cos(a1), y: Math.sin(a1) }), 1.2, 0.4);
      } else {
        const small = Math.min(s1 - s0, Math.PI * 2 - (s1 - s0));
        const start = small === s1 - s0 ? s0 : s1;
        const end = small === s1 - s0 ? s1 : s0 + Math.PI * 2;
        body += fade(angleArc(v, start, end > start ? end : start + small, 46, `${angs[i]}°`, C.rose), 1.2 + i * 0.2, 0.5);
        void mid;
      }
      const lx = v.x + (v.x > cx ? 28 : -28);
      const ly = v.y + (v.y > cy ? 44 : -26);
      body += fade(tx(lx, ly, names[i], { size: 30, fill: C.ink, latin: true, weight: 800 }), 0.6, 0.4);
    });
    if (a.labels.length > 0) {
      const sideLabel = (p: Pt, q: Pt, text: string): string => {
        const mx = (p.x + q.x) / 2;
        const my = (p.y + q.y) / 2;
        const dx = q.x - p.x;
        const dy = q.y - p.y;
        const len = Math.hypot(dx, dy) || 1;
        const nx = -dy / len;
        const ny = dx / len;
        const off = 34;
        return tx(mx + nx * off, my + ny * off + 8, text, { size: 26, fill: C.sky, latin: !hasAr(text), weight: 700 });
      };
      body += fade(sideLabel(A, B, lab(0)), 1.8, 0.4);
      body += fade(sideLabel(B, Cc, lab(1)), 2.0, 0.4);
      body += fade(sideLabel(Cc, A, lab(2)), 2.2, 0.4);
    }
  } else if (a.kind === 'rectangle') {
    const rw = Math.min(box.w * 0.55, 560);
    const rh = Math.min(box.h * 0.5, 320);
    const x = cx - rw / 2;
    const y = cy - rh / 2;
    body += fade(`<rect x="${num(x)}" y="${num(y)}" width="${num(rw)}" height="${num(rh)}" rx="10" fill="${C.tealLight}" stroke="${C.teal}" stroke-width="7"/>`, 0.3, 0.7);
    body += fade(rightMark({ x, y: y + rh }, { x: 1, y: 0 }, { x: 0, y: -1 }) + rightMark({ x: x + rw, y }, { x: -1, y: 0 }, { x: 0, y: 1 }), 1.0, 0.3);
    body += fade(tx(cx, y - 18, lab(0), { size: 28, fill: C.sky, latin: !hasAr(lab(0)), weight: 800 }), 1.4, 0.4);
    body += fade(tx(x - 22, cy + 8, lab(1), { size: 28, fill: C.sky, latin: !hasAr(lab(1)), weight: 800 }), 1.6, 0.4);
  } else if (a.kind === 'circle') {
    const r = Math.min(box.w, box.h) * 0.28;
    body += fade(`<circle cx="${num(cx)}" cy="${num(cy)}" r="${num(r)}" fill="${C.tealLight}" stroke="${C.teal}" stroke-width="7"/>`, 0.3, 0.7);
    body += fade(`<circle cx="${num(cx)}" cy="${num(cy)}" r="8" fill="${C.teal}"/>`, 0.8, 0.3);
    body += `<line x1="${num(cx)}" y1="${num(cy)}" x2="${num(cx + r)}" y2="${num(cy)}" stroke="${C.rose}" stroke-width="5" stroke-dasharray="14 10" pathLength="1"/>`;
    body += fade(tx(cx + r / 2, cy - 16, lab(0) || 'r', { size: 28, fill: C.rose, latin: true, weight: 800 }), 1.2, 0.4);
  } else if (a.kind === 'angle') {
    const deg = a.angles[0] ?? 60;
    const L = 320;
    const v = { x: cx - 120, y: cy + 120 };
    const p1 = { x: v.x + L, y: v.y };
    const p2 = { x: v.x + L * Math.cos(rad(-deg)), y: v.y + L * Math.sin(rad(-deg)) };
    body += fade(pl([p1, v, p2], C.ink, 8), 0.3, 0.6);
    body += fade(angleArc(v, rad(-deg), 0, 90, `${deg}°`, C.rose), 1.0, 0.8);
    body += fade(ci(v.x, v.y, 9, C.ink), 0.2, 0.3);
  } else {
    body += solidSvg(a.kind, a.labels, cx, cy);
  }
  return svgDoc(box.w, box.h, body);
}

function ci(cx: number, cy: number, r: number, fill: string): string {
  return `<circle cx="${num(cx)}" cy="${num(cy)}" r="${num(r)}" fill="${fill}"/>`;
}

// Isometric projection: x runs to the lower right, y to the lower left, z up.
const ISO_W = 0.866;
const ISO_H = 0.5;
function iso(x: number, y: number, z: number, s: number, o: Pt): Pt {
  return { x: o.x + (x - y) * ISO_W * s, y: o.y + (x + y) * ISO_H * s - z * s };
}

function solidSvg(kind: 'cube' | 'prism' | 'cylinder', labels: string[], cx: number, cy: number): string {
  const lab = (i: number): string => labels[i] ?? '';
  let out = '';
  if (kind === 'cube') {
    const s = 170;
    const o = { x: cx, y: cy + 150 };
    const P = (x: number, y: number, z: number): string => R2(iso(x, y, z, s, o));
    const top = `${P(0, 0, 1)} ${P(1, 0, 1)} ${P(1, 1, 1)} ${P(0, 1, 1)}`;
    const front = `${P(1, 0, 0)} ${P(1, 1, 0)} ${P(1, 1, 1)} ${P(1, 0, 1)}`;
    const side = `${P(0, 1, 0)} ${P(1, 1, 0)} ${P(1, 1, 1)} ${P(0, 1, 1)}`;
    out += fade(`<polygon points="${top}" fill="${C.tealLight}" stroke="${C.teal}" stroke-width="5" stroke-linejoin="round"/>`
      + `<polygon points="${front}" fill="${C.teal}" stroke="${C.teal}" stroke-width="5" stroke-linejoin="round"/>`
      + `<polygon points="${side}" fill="#0b5f58" stroke="${C.teal}" stroke-width="5" stroke-linejoin="round"/>`, 0.3, 0.8);
    out += fade(tx(iso(0.5, 0.5, 1, s, o).x, iso(0.5, 0.5, 1, s, o).y + 8, lab(0), { size: 28, fill: C.ink, latin: !hasAr(lab(0)), weight: 800 }), 1.5, 0.4);
    out += fade(tx(iso(1, 0.5, 0.5, s, o).x + 28, iso(1, 0.5, 0.5, s, o).y, lab(1), { size: 28, fill: C.sky, latin: !hasAr(lab(1)), weight: 800 }), 1.8, 0.4);
  } else if (kind === 'prism') {
    const s = 150;
    const o = { x: cx, y: cy + 140 };
    const P = (x: number, y: number, z: number): string => R2(iso(x, y, z, s, o));
    // Triangular prism: base triangle in the x-z plane, extruded along y.
    const ta = `${P(0, 0, 0)}`;
    const tb = `${P(2, 0, 0)}`;
    const tc = `${P(0, 0, 1.6)}`;
    const ta2 = `${P(0, 1.6, 0)}`;
    const tb2 = `${P(2, 1.6, 0)}`;
    const tc2 = `${P(0, 1.6, 1.6)}`;
    out += fade(`<polygon points="${tc} ${tc2} ${tb2} ${tb}" fill="${C.indigoMid}" stroke="${C.indigo}" stroke-width="5" stroke-linejoin="round"/>`
      + `<polygon points="${ta} ${tb} ${tb2} ${ta2}" fill="${C.indigo}" stroke="${C.indigo}" stroke-width="5" stroke-linejoin="round"/>`
      + `<polygon points="${ta} ${tc} ${tc2} ${ta2}" fill="${C.indigoLight}" stroke="${C.indigo}" stroke-width="5" stroke-linejoin="round"/>`, 0.3, 0.8);
    out += fade(tx(cx, cy + 260, lab(0) || 'V = Area of base × length', { size: 26, fill: C.sub, latin: !hasAr(lab(0) || 'x') }), 1.4, 0.4);
  } else {
    const r = 120;
    const h = 230;
    const o = { x: cx, y: cy + h / 2 - 20 };
    const rx = r * 1.22;
    const ry = r * 0.71;
    const topC = { x: o.x, y: o.y - h };
    const bottomC = { x: o.x, y: o.y };
    out += fade(`<path d="M${num(bottomC.x - rx)},${num(bottomC.y)} L${num(topC.x - rx)},${num(topC.y)} A${num(rx)},${num(ry)} 0 0 0 ${num(topC.x + rx)},${num(topC.y)} L${num(bottomC.x + rx)},${num(bottomC.y)} A${num(rx)},${num(ry)} 0 0 1 ${num(bottomC.x - rx)},${num(bottomC.y)} Z" fill="${C.skyPale}" stroke="${C.sky}" stroke-width="5"/>`
      + `<ellipse cx="${num(topC.x)}" cy="${num(topC.y)}" rx="${num(rx)}" ry="${num(ry)}" fill="${C.skyLight}" stroke="${C.sky}" stroke-width="5"/>`, 0.3, 0.8);
    out += fade(tx(topC.x + rx + 30, (topC.y + bottomC.y) / 2, lab(1) || 'h', { size: 28, fill: C.sky, latin: true, weight: 800 }), 1.3, 0.4);
    out += fade(tx(cx, bottomC.y + 56, lab(0) || 'r', { size: 28, fill: C.rose, latin: true, weight: 800 }), 1.5, 0.4);
  }
  return out;
}

export { SERIES, badge, drawPath, esc, fsz, grad, icon, at, pl, panel, pg };
