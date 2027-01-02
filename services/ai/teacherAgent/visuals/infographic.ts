import { C, SERIES } from './palette';
import { arrowMarker, badge, fade, fitSize, grad, hasAr, icon, num, panel, pl, rr, svgDoc, tx, wrapText } from './svgKit';
import type { InfoKind } from './types';
import { annotated, compare, flashcards, hero, stats } from './infoRich';

const TITLE = (t: string | undefined, w: number): string => (t ? tx(w / 2, 66, t, { size: 30, fill: C.ink, weight: 800 }) : '');
const ICONS = ['check', 'star', 'bulb', 'leaf', 'bolt'] as const;
const GRADS = SERIES.map(([l, d], i) => grad(`s${i}`, l, d)).join('') + arrowMarker('ar', C.green);

/** Process steps with numbered icon badges, joined by arrows. */
function steps(items: string[], box: { w: number; h: number }, title?: string): string {
  const n = Math.max(1, Math.min(items.length, 6));
  const top = title ? 120 : 70;
  const cols = n <= 3 ? n : Math.ceil(n / 2);
  const rows = n <= 3 ? 1 : 2;
  const cw = (box.w - 80) / cols;
  const ch = (box.h - top - 40) / rows;
  let body = panel(box.w, box.h, C.teal) + TITLE(title, box.w);
  items.slice(0, n).forEach((it, i) => {
    const r = Math.floor(i / cols);
    const c = i % cols;
    const x = 40 + c * cw + 12;
    const y = top + r * ch + 10;
    const bw = cw - 24;
    const bh = ch - 28;
    const size = fitSize(it, bw - 40, bh - 150, [32, 30, 28, 26, 24, 22]);
    const lines = wrapText(it, bw - 40, size);
    body += fade(rr(x, y, bw, bh, 24, C.tealPale, `stroke="${C.tealLight}" stroke-width="3"`)
      + badge(x + bw / 2, y + 62, 40, 's0', String(i + 1), 34)
      + `<g transform="translate(${num(x + bw - 52)} ${num(y + 28)})">${icon(ICONS[i % ICONS.length], 0, 0, 28, C.teal)}</g>`
      + lines.slice(0, 4).map((l, k) => tx(x + bw / 2, y + 140 + k * size * 1.35, l, { size, fill: C.ink, weight: 700 })).join(''), 0.4 + i * 0.5, 0.6, 18);
    if (i < n - 1 && c < cols - 1) {
      body += fade(pl([{ x: x + bw + 4, y: y + bh / 2 }, { x: x + cw - 4, y: y + bh / 2 }], C.teal, 5), 0.8 + i * 0.5, 0.4);
    }
  });
  return body;
}

/** Cycle: nodes around a ring, with curved arrows between them. */
function cycle(items: string[], box: { w: number; h: number }, title?: string): string {
  const n = Math.max(2, Math.min(items.length, 6));
  const cx = box.w / 2;
  const cy = box.h / 2 + (title ? 30 : 0);
  const R = Math.min(box.w, box.h) * 0.3;
  let body = panel(box.w, box.h, C.green) + TITLE(title, box.w);
  body += fade(`<circle cx="${num(cx)}" cy="${num(cy)}" r="${num(R)}" fill="none" stroke="${C.greenLight}" stroke-width="10"/>`, 0.2, 0.5);
  const pts = items.slice(0, n).map((_, i) => {
    const a = -Math.PI / 2 + (i / n) * Math.PI * 2;
    return { x: cx + R * Math.cos(a), y: cy + R * Math.sin(a) };
  });
  for (let i = 0; i < n; i += 1) {
    const p = pts[i];
    const q = pts[(i + 1) % n];
    const mx = (p.x + q.x) / 2 + (cx - (p.x + q.x) / 2) * 0.25;
    const my = (p.y + q.y) / 2 + (cy - (p.y + q.y) / 2) * 0.25;
    body += fade(`<path d="M${num(p.x)},${num(p.y)} Q${num(mx)},${num(my)} ${num(q.x)},${num(q.y)}" fill="none" stroke="${C.green}" stroke-width="7" stroke-linecap="round" marker-end="url(#ar)"/>`, 0.6 + i * 0.4, 0.5);
  }
  items.slice(0, n).forEach((it, i) => {
    const p = pts[i];
    const size = fitSize(it, 220, 80, [32, 30, 28, 26, 24, 22]);
    const lines = wrapText(it, 220, size).slice(0, 2);
    body += fade(`<g>${`<circle cx="${num(p.x)}" cy="${num(p.y)}" r="52" fill="url(#s${(i + 2) % SERIES.length})" filter="url(#shs)"/>`}`
      + lines.map((l, k) => tx(p.x, p.y + 8 + (k - (lines.length - 1) / 2) * size * 1.3, l, { size, fill: '#ffffff', weight: 800 })).join('')
      + '</g>', 0.5 + i * 0.4, 0.5);
  });
  return body;
}

/** Two panels side by side with a versus badge in the middle. */
function vs(headers: string[], rows: string[][], box: { w: number; h: number }, title?: string): string {
  const top = title ? 120 : 60;
  const half = (box.w - 120) / 2;
  const left = { x: 40, color: C.indigo, pale: C.indigoPale, head: headers[0] ?? '' };
  const right = { x: 80 + half, color: C.rose, pale: C.rosePale, head: headers[1] ?? '' };
  let body = panel(box.w, box.h, C.indigo) + TITLE(title, box.w);
  [left, right].forEach((side, si) => {
    const col = rows.map((r) => r[si] ?? '').filter(Boolean);
    body += fade(rr(side.x, top, half, box.h - top - 40, 26, side.pale, `stroke="${side.color}" stroke-width="4"`)
      + tx(side.x + half / 2, top + 60, side.head, { size: 32, fill: side.color, weight: 800 }), 0.3 + si * 0.4, 0.6, 14);
    col.slice(0, 6).forEach((item, i) => {
      const size = fitSize(item, half - 80, 70, [32, 30, 28, 26, 24, 22]);
      const lines = wrapText(item, half - 80, size).slice(0, 2);
      body += fade(`<circle cx="${num(side.x + 44)}" cy="${num(top + 130 + i * 92 + 16)}" r="14" fill="${side.color}"/>`
        + lines.map((l, k) => tx(side.x + half - 30, top + 130 + i * 92 + 24 + k * size * 1.3, l, { size, fill: C.ink, anchor: 'end', weight: 700 })).join(''), 0.9 + si * 0.4 + i * 0.25, 0.5, 10);
    });
  });
  body += fade(`<circle cx="${num(box.w / 2)}" cy="${num(top + 170)}" r="42" fill="url(#s2)" filter="url(#sh)"/>`
    + tx(box.w / 2, top + 184, 'vs', { size: 30, fill: '#ffffff', weight: 800, latin: true }), 1.2, 0.5);
  return body;
}

/** Timeline: a line with dated events alternating above and below. */
function timeline(items: string[], box: { w: number; h: number }, title?: string): string {
  const n = Math.max(1, Math.min(items.length, 7));
  const y = box.h / 2 + (title ? 30 : 0);
  const x0 = 110;
  const x1 = box.w - 110;
  let body = panel(box.w, box.h, C.amber) + TITLE(title, box.w);
  body += fade(pl([{ x: x0, y }, { x: x1, y }], C.amber, 9), 0.2, 0.6);
  items.slice(0, n).forEach((it, i) => {
    const x = n === 1 ? box.w / 2 : x0 + ((x1 - x0) * i) / (n - 1);
    const up = i % 2 === 0;
    const size = fitSize(it, 260, 150, [32, 30, 28, 26, 24, 22]);
    const lines = wrapText(it, 260, size).slice(0, 4);
    const ty = up ? y - 70 : y + 90;
    body += fade(`<line x1="${num(x)}" y1="${num(y)}" x2="${num(x)}" y2="${num(up ? y - 26 : y + 26)}" stroke="${C.amber}" stroke-width="4"/>`
      + `<circle cx="${num(x)}" cy="${num(y)}" r="16" fill="${C.amber}" stroke="#ffffff" stroke-width="5"/>`
      + lines.map((l, k) => tx(x, ty - (up ? (lines.length - 1 - k) * size * 1.3 : -k * size * 1.3), l, { size, fill: C.ink, weight: 700 })).join(''), 0.5 + i * 0.5, 0.5);
  });
  return body;
}

/** Key facts: a column of callouts, each with a badge. */
function facts(items: string[], box: { w: number; h: number }, title?: string): string {
  const n = Math.max(1, Math.min(items.length, 5));
  const top = title ? 120 : 60;
  const rowH = (box.h - top - 40) / n;
  let body = panel(box.w, box.h, C.sky) + TITLE(title, box.w);
  items.slice(0, n).forEach((it, i) => {
    const y = top + i * rowH;
    const size = fitSize(it, box.w - 230, rowH - 24, [32, 30, 28, 26, 24, 22]);
    const lines = wrapText(it, box.w - 230, size).slice(0, 2);
    body += fade(rr(60, y + 6, box.w - 120, rowH - 18, 20, C.skyPale)
      + badge(110, y + rowH / 2 - 2, 26, `s${(i + 4) % SERIES.length}`, String(i + 1), 26)
      + lines.map((l, k) => tx(box.w - 110, y + rowH / 2 + (k - (lines.length - 1) / 2) * size * 1.3 + size * 0.35, l, { size, fill: C.ink, anchor: 'end', weight: 700 })).join(''), 0.3 + i * 0.4, 0.5, 14);
  });
  return body;
}

/** Big number stat: items[0] is the number, items[1] the label. */
function stat(items: string[], box: { w: number; h: number }, title?: string): string {
  const big = (items[0] ?? '').slice(0, 12);
  const label = items[1] ?? '';
  let body = panel(box.w, box.h, C.rose) + TITLE(title, box.w);
  body += fade(tx(box.w / 2, box.h * 0.5, big, { size: Math.min(160, box.h * 0.36), fill: C.rose, weight: 800, latin: true }), 0.3, 0.8, 20);
  if (label) {
    const size = fitSize(label, box.w - 120, 90, [32, 30, 28, 26]);
    body += fade(wrapText(label, box.w - 120, size).slice(0, 2).map((l, k) => tx(box.w / 2, box.h * 0.78 + k * size * 1.3, l, { size, fill: C.sub, weight: 700 })).join(''), 1.0, 0.6);
  }
  return body;
}

/** "Did you know" badge with a bulb, and the fact in a rounded bubble. */
function didYouKnow(items: string[], box: { w: number; h: number }, title?: string): string {
  const fact = items.join(' ') || '';
  const size = fitSize(fact, box.w - 260, box.h - 200, [36, 34, 32, 30, 28, 26, 24, 22]);
  const lines = wrapText(fact, box.w - 260, size).slice(0, 6);
  let body = panel(box.w, box.h, C.amber) + TITLE(title ?? 'هل تعلم؟', box.w);
  body += fade(`<circle cx="${num(box.w / 2)}" cy="${num(140)}" r="58" fill="url(#s2)" filter="url(#sh)"/>`
    + `<g transform="translate(${num(box.w / 2)} 140) scale(1.5)">${icon('bulb', 0, 0, 40, '#ffffff')}</g>`, 0.3, 0.7, 12);
  body += fade(rr(110, 240, box.w - 220, box.h - 290, 30, C.amberPale, `stroke="${C.amberLight}" stroke-width="3"`)
    + lines.map((l, k) => tx(box.w / 2, 300 + k * size * 1.4, l, { size, fill: C.ink, weight: 700 })).join(''), 0.9, 0.6);
  return body;
}

/** Quiz: the question, lettered choices, and a green reveal of the answer after a pause. */
export function renderQuiz(a: { question: string; choices: string[]; answer?: number }, box: { w: number; h: number }): string {
  const letters = hasAr(a.question) ? ['أ', 'ب', 'ج', 'د'] : ['A', 'B', 'C', 'D'];
  let body = panel(box.w, box.h, C.violet);
  const qSize = fitSize(a.question, box.w - 150, 150, [34, 32, 30, 28, 26, 24]);
  const qLines = wrapText(a.question, box.w - 150, qSize).slice(0, 3);
  body += fade(qLines.map((l, k) => tx(box.w / 2, 110 + k * qSize * 1.35, l, { size: qSize, fill: C.violet, weight: 800 })).join(''), 0.2, 0.6);
  const n = Math.min(4, a.choices.length);
  const top = 110 + qLines.length * qSize * 1.35 + 30;
  const rowH = (box.h - top - 40) / Math.max(1, n);
  a.choices.slice(0, n).forEach((c, i) => {
    const y = top + i * rowH;
    const correct = a.answer === i;
    const size = fitSize(c, box.w - 220, rowH - 20, [32, 30, 28, 26, 24, 22]);
    const lines = wrapText(c, box.w - 220, size).slice(0, 2);
    const fill = correct ? C.greenPale : C.violetPale;
    const stroke = correct ? C.green : C.violetLight;
    body += fade(rr(60, y + 4, box.w - 120, rowH - 14, 20, fill, `stroke="${stroke}" stroke-width="3"`)
      + badge(110, y + rowH / 2 - 2, 24, `s${i % SERIES.length}`, letters[i] ?? String(i + 1), 24)
      + lines.map((l, k) => tx(box.w - 110, y + rowH / 2 + (k - (lines.length - 1) / 2) * size * 1.3 + size * 0.35, l, { size, fill: C.ink, anchor: 'end', weight: 700 })).join(''), 0.5 + i * 0.3, 0.5, 10);
    if (correct) {
      body += fade(`<g transform="translate(${num(box.w - 260)} ${num(y + rowH / 2 - 4)})">${icon('check', 0, 0, 30, C.green)}</g>`
        + '', 3.6, 0.5);
    }
  });
  if (a.answer === undefined) body += '';
  return svgDoc(box.w, box.h, body, GRADS);
}

export function renderInfographic(a: { kind: InfoKind; title?: string; items: string[]; headers: string[]; rows: string[][] }, box: { w: number; h: number }): string {
  switch (a.kind) {
    case 'steps': return svgDoc(box.w, box.h, steps(a.items, box, a.title), GRADS);
    case 'cycle': return svgDoc(box.w, box.h, cycle(a.items, box, a.title), GRADS);
    case 'vs': return svgDoc(box.w, box.h, vs(a.headers, a.rows, box, a.title), GRADS);
    case 'timeline': return svgDoc(box.w, box.h, timeline(a.items, box, a.title), GRADS);
    case 'facts': return svgDoc(box.w, box.h, facts(a.items, box, a.title), GRADS);
    case 'stat': return svgDoc(box.w, box.h, stat(a.items, box, a.title), GRADS);
    case 'annotated': return svgDoc(box.w, box.h, annotated(a, box), GRADS);
    case 'compare': return svgDoc(box.w, box.h, compare(a, box), GRADS);
    case 'flashcards': return svgDoc(box.w, box.h, flashcards(a, box), GRADS);
    case 'hero': return svgDoc(box.w, box.h, hero(a, box), GRADS);
    case 'stats': return svgDoc(box.w, box.h, stats(a, box), GRADS);
    default: return svgDoc(box.w, box.h, didYouKnow(a.items, box, a.title), GRADS);
  }
}

