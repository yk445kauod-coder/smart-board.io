import { C, SERIES } from './palette';
import { at, badge, drawPath, esc, fade, fitSize, fsz, grad, hasAr, num, panel, rr, svgDoc, tx, wrapText } from './svgKit';
import { niceStep, parseFunction, plotPolylines, ticksBetween, type Pt, type Window } from './plotMath';

const PAD_L = 110;
const PAD_R = 50;
const PAD_T = 110;
const PAD_B = 110;

const titleOf = (title: string | undefined, w: number): string => (title ? tx(w / 2, 66, title, { size: 30, fill: C.ink, weight: 800 }) : '');

/** Function plot with grid, axes, labelled points and a curve that draws itself on. */
export function renderPlot(a: { title?: string; fns: string[]; xRange: [number, number]; yRange: [number, number]; points: Array<{ x: number; y: number; label?: string }>; xLabel?: string; yLabel?: string }, box: { w: number; h: number }): string {
  const [x0, x1] = a.xRange[0] < a.xRange[1] ? a.xRange : [a.xRange[1], a.xRange[0]];
  const [y0, y1] = a.yRange[0] < a.yRange[1] ? a.yRange : [a.yRange[1], a.yRange[0]];
  const top = a.title ? PAD_T : 40;
  const left = PAD_L;
  const right = box.w - PAD_R;
  const bottom = box.h - PAD_B;
  const pw = right - left;
  const ph = bottom - top;
  const X = (x: number): number => left + ((x - x0) / (x1 - x0)) * pw;
  const Y = (y: number): number => bottom - ((y - y0) / (y1 - y0)) * ph;
  const win: Window = { x0, x1, y0, y1 };
  const xs = niceStep(x1 - x0, 8);
  const ys = niceStep(y1 - y0, 6);
  let body = panel(box.w, box.h, C.sky) + titleOf(a.title, box.w);
  let grid = '';
  for (const v of ticksBetween(x0, x1, xs)) {
    grid += `<line x1="${num(X(v))}" y1="${num(top)}" x2="${num(X(v))}" y2="${num(bottom)}" stroke="${C.line}" stroke-width="1.5" stroke-dasharray="6 6"/>`;
    grid += tx(X(v), bottom + 36, String(v), { size: 22, fill: C.sub, latin: true });
  }
  for (const v of ticksBetween(y0, y1, ys)) {
    grid += `<line x1="${num(left)}" y1="${num(Y(v))}" x2="${num(right)}" y2="${num(Y(v))}" stroke="${C.line}" stroke-width="1.5" stroke-dasharray="6 6"/>`;
    grid += tx(left - 14, Y(v) + 8, String(v), { size: 22, fill: C.sub, anchor: 'end', latin: true });
  }
  body += fade(grid, 0.1, 0.5);
  // Axes sit on zero when zero is inside the window, else on the edge.
  const ay = y0 <= 0 && y1 >= 0 ? Y(0) : bottom;
  const axx = x0 <= 0 && x1 >= 0 ? X(0) : left;
  body += fade(`<line x1="${num(left)}" y1="${num(ay)}" x2="${num(right)}" y2="${num(ay)}" stroke="${C.ink}" stroke-width="3" stroke-linecap="round"/>`
    + `<line x1="${num(axx)}" y1="${num(top)}" x2="${num(axx)}" y2="${num(bottom)}" stroke="${C.ink}" stroke-width="3" stroke-linecap="round"/>`
    + `<path d="M${num(right)},${num(ay)} l-12,-7 l0,14 z" fill="${C.ink}"/>`
    + `<path d="M${num(axx)},${num(top)} l-7,12 l14,0 z" fill="${C.ink}"/>`
    + (a.xLabel ? tx(right - 8, ay - 14, a.xLabel, { size: 24, fill: C.sub, anchor: 'end', latin: !hasAr(a.xLabel) }) : '')
    + (a.yLabel ? tx(axx + 10, top - 6, a.yLabel, { size: 24, fill: C.sub, anchor: 'start', latin: !hasAr(a.yLabel) }) : ''), 0.3, 0.4);
  const palette = ['#0ea5e9', '#f43f5e', '#22c55e', '#f59e0b'];
  a.fns.slice(0, 4).forEach((src, i) => {
    const f = parseFunction(src);
    if (!f) return;
    const lines = plotPolylines(f, win);
    const color = palette[i % palette.length];
    lines.forEach((line, li) => {
      const d = line.map((p: Pt, k: number) => `${k === 0 ? 'M' : 'L'}${num(X(p.x))},${num(Y(p.y))}`).join(' ');
      body += drawPath(d, `fill="none" stroke="${color}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"`, 0.8 + i * 0.5 + li * 0.1, 1.4);
    });
    const label = `y = ${src.replace(/^\s*(y|f\(x\))\s*=\s*/i, '')}`;
    body += fade(tx(right - 10, top + 30 + i * 34, label, { size: 22, fill: color, anchor: 'end', latin: true, weight: 700 }), 1.6 + i * 0.3, 0.5);
  });
  a.points.slice(0, 12).forEach((p, i) => {
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y) || p.x < x0 || p.x > x1 || p.y < y0 || p.y > y1) return;
    const t = 2.4 + i * 0.25;
    const label = p.label ? `${p.label} (${p.x}, ${p.y})` : `(${p.x}, ${p.y})`;
    const lx = X(p.x);
    const ly = Y(p.y);
    const anchor = lx > right - 170 ? 'end' : 'start';
    body += fade(`<circle cx="${num(lx)}" cy="${num(ly)}" r="11" fill="#ffffff" stroke="${C.rose}" stroke-width="5"/>`
      + tx(lx + (anchor === 'end' ? -16 : 16), ly - 16, label, { size: 22, fill: C.rose, anchor, latin: !hasAr(label), weight: 700 }), t, 0.5);
  });
  return svgDoc(box.w, box.h, body);
}

/** Bar, line or pie chart with values that grow in turn. */
export function renderChart(a: { kind: 'bar' | 'pie' | 'line'; title?: string; labels: string[]; values: number[] }, box: { w: number; h: number }): string {
  const n = Math.min(a.labels.length, a.values.length, 12);
  const labels = a.labels.slice(0, n);
  const values = a.values.slice(0, n).map((v) => (Number.isFinite(v) ? Math.max(0, v) : 0));
  let body = panel(box.w, box.h, C.teal) + titleOf(a.title, box.w);
  const top = a.title ? PAD_T : 50;
  if (a.kind === 'pie') {
    const total = values.reduce((s, v) => s + v, 0) || 1;
    const cx = box.w * 0.36;
    const cy = (top + box.h - 40) / 2 + 10;
    const R = Math.min(box.w * 0.3, (box.h - top - 60) / 2);
    let start = -Math.PI / 2;
    values.forEach((v, i) => {
      const sweep = (v / total) * Math.PI * 2;
      const end = start + sweep;
      const large = sweep > Math.PI ? 1 : 0;
      const p1 = [cx + R * Math.cos(start), cy + R * Math.sin(start)];
      const p2 = [cx + R * Math.cos(end), cy + R * Math.sin(end)];
      const d = sweep >= Math.PI * 2 - 1e-6
        ? `M${num(cx - R)},${num(cy)} a${num(R)},${num(R)} 0 1,0 ${num(2 * R)},0 a${num(R)},${num(R)} 0 1,0 ${num(-2 * R)},0`
        : `M${num(cx)},${num(cy)} L${num(p1[0])},${num(p1[1])} A${num(R)},${num(R)} 0 ${large} 1 ${num(p2[0])},${num(p2[1])} Z`;
      const color = `url(#s${i % SERIES.length})`;
      body += fade(`<path d="${d}" fill="${color}" stroke="#ffffff" stroke-width="4"/>`, 0.4 + i * 0.25, 0.5);
      start = end;
    });
    const lx = box.w * 0.62;
    labels.forEach((lab, i) => {
      const y = top + 40 + i * 52;
      const pct = Math.round((values[i] / total) * 100);
      body += fade(rr(lx, y - 22, 26, 26, 6, SERIES[i % SERIES.length][1])
        + tx(lx + 42, y, `${lab}  ${pct}%`, { size: 26, fill: C.ink, anchor: 'start', weight: 700 }), 1.2 + i * 0.2, 0.5);
    });
    return svgDoc(box.w, box.h, body, seriesGradsOnce());
  }
  const maxV = Math.max(1, ...values);
  const left = PAD_L;
  const right = box.w - PAD_R;
  const bottom = box.h - PAD_B;
  const plotH = bottom - top;
  const slot = (right - left) / Math.max(1, n);
  const yStep = niceStep(maxV, 5);
  const top2 = Math.ceil(maxV / yStep) * yStep;
  const Y = (v: number): number => bottom - (v / top2) * plotH;
  let grid = '';
  for (const v of ticksBetween(0, top2, yStep)) {
    grid += `<line x1="${num(left)}" y1="${num(Y(v))}" x2="${num(right)}" y2="${num(Y(v))}" stroke="${C.line}" stroke-width="1.5"/>`;
    grid += tx(left - 14, Y(v) + 8, String(v), { size: 22, fill: C.sub, anchor: 'end', latin: true });
  }
  body += fade(grid, 0.1, 0.5);
  body += fade(`<line x1="${num(left)}" y1="${num(bottom)}" x2="${num(right)}" y2="${num(bottom)}" stroke="${C.ink}" stroke-width="3"/>`, 0.3, 0.4);
  const labelFit = fitSize(labels.join(' '), slot, 60, [24, 22]);
  if (a.kind === 'bar') {
    values.forEach((v, i) => {
      const cx = left + slot * (i + 0.5);
      const bw = slot * 0.56;
      const h = (v / top2) * plotH;
      body += `<g transform="translate(${num(cx)} ${num(bottom)})"><g><animateTransform attributeName="transform" type="scale" values="1 0;1 1" begin="${at(0.6 + i * 0.2)}" dur="0.9s" fill="freeze"/>`
        + `<rect x="${num(-bw / 2)}" y="${num(-h)}" width="${num(bw)}" height="${num(h)}" rx="10" fill="url(#s${i % SERIES.length})"/></g></g>`;
      body += fade(tx(cx, Y(v) - 12, String(v), { size: 24, fill: C.ink, latin: true, weight: 800 }), 1.4 + i * 0.2, 0.4);
      body += fade(tx(cx, bottom + 36, labels[i], { size: labelFit, fill: C.sub }), 0.4, 0.5);
    });
  } else {
    const pts = values.map((v, i) => ({ x: left + slot * (i + 0.5), y: Y(v) }));
    const d = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${num(p.x)},${num(p.y)}`).join(' ');
    if (pts.length > 1) body += drawPath(d, `fill="none" stroke="${C.indigo}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"`, 0.6, 1.6);
    pts.forEach((p, i) => {
      body += fade(`<circle cx="${num(p.x)}" cy="${num(p.y)}" r="12" fill="#ffffff" stroke="${C.indigoMid}" stroke-width="5"/>`
        + tx(p.x, p.y - 22, String(values[i]), { size: 24, fill: C.indigo, latin: true, weight: 800 }), 0.8 + i * 0.25, 0.4);
      body += fade(tx(p.x, bottom + 36, labels[i], { size: labelFit, fill: C.sub }), 0.4, 0.5);
    });
  }
  return svgDoc(box.w, box.h, body, seriesGradsOnce());
}

function seriesGradsOnce(): string {
  return SERIES.map(([light, deep], i) => grad(`s${i}`, light, deep)).join('');
}

/** Number line from min to max with ticks and optional marked points. */
export function renderNumberLine(a: { min: number; max: number; step: number; marks?: number[]; title?: string }, box: { w: number; h: number }): string {
  const lo = Math.min(a.min, a.max);
  const hi = Math.max(a.min, a.max);
  const left = 120;
  const right = box.w - 120;
  const y = box.h / 2 + 10;
  const X = (v: number): number => left + ((v - lo) / (hi - lo || 1)) * (right - left);
  let body = panel(box.w, box.h, C.amber) + titleOf(a.title, box.w);
  body += fade(`<line x1="${num(left)}" y1="${num(y)}" x2="${num(right)}" y2="${num(y)}" stroke="${C.ink}" stroke-width="6" stroke-linecap="round"/>`, 0.2, 0.6);
  for (const v of ticksBetween(lo, hi, a.step > 0 ? a.step : 1)) {
    body += fade(`<line x1="${num(X(v))}" y1="${num(y - 16)}" x2="${num(X(v))}" y2="${num(y + 16)}" stroke="${C.ink}" stroke-width="4"/>`
      + tx(X(v), y + 60, String(v), { size: 26, fill: C.ink, latin: true, weight: 700 }), 0.5, 0.3);
  }
  (a.marks ?? []).slice(0, 8).forEach((m, i) => {
    if (m < lo || m > hi) return;
    body += fade(`<circle cx="${num(X(m))}" cy="${num(y)}" r="16" fill="${C.amber}"/>`, 1.4 + i * 0.25, 0.4);
  });
  return svgDoc(box.w, box.h, body);
}

/** Fraction shown as equal parts: bar or circle, with the shaded parts filled in turn. */
export function renderFraction(a: { num: number; den: number; style: 'bar' | 'circle'; title?: string }, box: { w: number; h: number }): string {
  const den = Math.max(1, Math.min(12, Math.round(a.den)));
  const numer = Math.max(0, Math.min(den, Math.round(a.num)));
  let body = panel(box.w, box.h, C.violet) + titleOf(a.title, box.w);
  const cellsTop = a.title ? 150 : 110;
  if (a.style === 'circle') {
    const R = Math.min(box.w * 0.22, (box.h - cellsTop - 90) / 2);
    const cx = box.w / 2;
    const cy = cellsTop + R + 20;
    for (let i = 0; i < den; i += 1) {
      const s = -Math.PI / 2 + (i / den) * Math.PI * 2;
      const e = -Math.PI / 2 + ((i + 1) / den) * Math.PI * 2;
      const p1 = `${num(cx + R * Math.cos(s))},${num(cy + R * Math.sin(s))}`;
      const p2 = `${num(cx + R * Math.cos(e))},${num(cy + R * Math.sin(e))}`;
      const d = `M${num(cx)},${num(cy)} L${p1} A${num(R)},${num(R)} 0 0 1 ${p2} Z`;
      const on = i < numer;
      body += fade(`<path d="${d}" fill="${on ? C.violetMid : C.violetPale}" stroke="${C.violet}" stroke-width="3"/>`, 0.3 + i * 0.15, 0.4);
    }
  } else {
    // Cells never leave the box: they stop above the label (its baseline is box.h - 46, so about 100 units from the bottom)
    // and keep a usable height even when the box is short. Width shrinks with the box, and the row stays centred.
    const cellW = Math.max(20, Math.min(120, (box.w - 120) / den));
    const x0 = Math.max(0, (box.w - cellW * den) / 2);
    const floor = box.h - 100;
    const cellH = Math.max(20, Math.min(150, floor - (cellsTop + 30)));
    const y0 = Math.max(8, Math.min(cellsTop + 30, floor - cellH));
    for (let i = 0; i < den; i += 1) {
      body += fade(rr(x0 + i * cellW + 3, y0, cellW - 6, cellH, 14, i < numer ? C.violetMid : C.violetPale, `stroke="${C.violet}" stroke-width="3"`), 0.3 + i * 0.15, 0.4);
    }
  }
  body += fade(tx(box.w / 2, box.h - 46, `${numer} / ${den}`, { size: 40, fill: C.violet, latin: true, weight: 800 }), 0.4 + den * 0.15, 0.5);
  return svgDoc(box.w, box.h, body, '');
}

export function wrapCount(text: string, w: number): number {
  return wrapText(text, w, fsz(24)).length;
}

export { badge, esc, fade };
