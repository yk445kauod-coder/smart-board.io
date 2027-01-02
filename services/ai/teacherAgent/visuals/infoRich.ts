/**
 * Rich infographic components for the board: an annotated art piece with callouts,
 * a comparison with header icons, flip flashcards, a hero definition card and stat tiles.
 * Each returns the body of one SVG; the caller wraps it with the shared gradients.
 * Boxes at or under NARROW_W (phones) use one column and stack everything.
 */
import { C, SERIES } from './palette';
import { at, ci, fade, fitSize, hasAr, icon, ln, num, panel, pl, rr, tx, wrapText, badge } from './svgKit';

export const RICH_KINDS = ['annotated', 'compare', 'flashcards', 'hero', 'stats'] as const;
export type RichKind = (typeof RICH_KINDS)[number];

export const NARROW_W = 600;

export interface RichInput {
  title?: string;
  items: string[];
  headers: string[];
  rows: string[][];
}

type Box = { w: number; h: number };

const SIZES = [32, 30, 28, 26, 24, 22];
const HEAD_ICONS = ['star', 'bulb', 'leaf', 'bolt', 'check'] as const;
const grad = (i: number): string => `url(#s${i % SERIES.length})`;
const deep = (i: number): string => SERIES[i % SERIES.length][1];
const topOf = (title?: string): number => (title ? 116 : 64);

function heading(t: string | undefined, w: number): string {
  if (!t) return '';
  const s = fitSize(t, w - 160, 56, [30, 28, 26, 24, 22]);
  const lines = wrapText(t, w - 160, s).slice(0, 2);
  const y0 = 62 - ((lines.length - 1) * s * 1.3) / 2;
  return lines.map((l, i) => tx(w / 2, y0 + i * s * 1.3, l, { size: s, fill: C.ink, weight: 800 })).join('');
}

/** Centred lines of text around (x, y), at most `max` lines. */
function block(x: number, y: number, text: string, width: number, size: number, opt: { fill: string; max?: number; weight?: number }): string {
  const lines = wrapText(text, width, size).slice(0, opt.max ?? 3);
  const y0 = y - ((lines.length - 1) * size * 1.3) / 2 + size * 0.35;
  return lines.map((l, i) => tx(x, y0 + i * size * 1.3, l, { size, fill: opt.fill, weight: opt.weight ?? 700 })).join('');
}

/** Art piece: a soft stage, a glowing orb with a leaf glyph, and two floating dots. */
function artPiece(x: number, y: number, w: number, h: number): string {
  const cx = x + w / 2;
  const cy = y + h / 2;
  const R = Math.min(w, h) * 0.26;
  return rr(x, y, w, h, 40, C.tealPale, `stroke="${C.tealLight}" stroke-width="3"`)
    + ci(cx, cy, R * 1.5, C.tealLight, 'fill-opacity="0.55"')
    + ci(cx, cy, R, 'url(#s0)', 'filter="url(#sh)"')
    + `<g transform="translate(${num(cx)} ${num(cy)}) scale(${num((R / 40) * 1.1)})">${icon('leaf', 0, 0, 40, '#ffffff')}</g>`
    + ci(x + w * 0.12, y + h * 0.88, 16, C.amberMid, 'fill-opacity="0.8"')
    + ci(x + w * 0.9, y + h * 0.12, 22, C.skyLight, 'fill-opacity="0.8"');
}

const ANCHOR_FRAC = [0.2, 0.5, 0.8];

/** Art piece with numbered callouts: leader lines to anchor dots on the art (phones: numbered list below). */
export function annotated(a: RichInput, box: Box): string {
  const labels = a.items.filter(Boolean).slice(0, 6);
  const caption = a.headers[0];
  const top = topOf(a.title);
  const narrow = box.w <= NARROW_W;
  const artW = narrow ? box.w - 120 : Math.min(380, box.w - 640);
  const artH = narrow ? Math.min(240, (box.h - top) * 0.4) : Math.min(340, box.h - top - 150);
  const artX = (box.w - artW) / 2;
  const artY = narrow ? top : top + (box.h - top - 60 - artH) / 2;
  const anchor = (i: number): { x: number; y: number } => ({
    x: artX + artW * (i % 2 ? 0.8 : 0.2),
    y: artY + artH * ANCHOR_FRAC[Math.min(Math.floor(i / 2), 2)],
  });
  let body = panel(box.w, box.h, C.teal) + heading(a.title, box.w);
  body += fade(artPiece(artX, artY, artW, artH), 0.1, 0.8);
  if (caption && !narrow) body += fade(tx(box.w / 2, artY + artH + 42, wrapText(caption, artW + 200, 30)[0] ?? '', { size: 30, fill: C.teal, weight: 800 }), 0.6, 0.6);
  if (narrow) {
    const listTop = artY + artH + (caption ? 74 : 30);
    const rowH = Math.min(96, (box.h - listTop - 30) / Math.max(1, labels.length));
    labels.forEach((text, i) => {
      const p = anchor(i);
      body += fade(badge(p.x, p.y, 22, `s${i % SERIES.length}`, String(i + 1), 24), 0.4 + i * 0.4, 0.5);
      const cy = listTop + rowH * (i + 0.5);
      const size = fitSize(text, box.w - 230, rowH - 24, SIZES);
      body += fade(rr(40, cy - rowH / 2 + 6, box.w - 80, rowH - 12, 22, C.paper, `stroke="${deep(i)}" stroke-width="3" filter="url(#shs)"`)
        + badge(76, cy, 24, `s${i % SERIES.length}`, String(i + 1), 24)
        + block(box.w / 2 + 40, cy, text, box.w - 230, size, { fill: C.ink, max: 2 }), 0.6 + i * 0.4, 0.5);
    });
    return body;
  }
  const LW = 250;
  const LH = 84;
  const rowH = (box.h - top - 60) / 3;
  labels.forEach((text, i) => {
    const k = Math.floor(i / 2);
    const side = i % 2;
    const cy = top + rowH * (k + 0.5);
    const bx = side ? box.w - 40 - LW : 40;
    const p = anchor(i);
    const color = deep(i);
    const edge = side ? bx : bx + LW;
    const size = fitSize(text, LW - 60, LH - 24, SIZES);
    body += fade(ln(edge, cy, p.x, p.y, color, 3)
      + ci(p.x, p.y, 13, '#ffffff', `stroke="${color}" stroke-width="4"`)
      + ci(p.x, p.y, 5, color)
      + rr(bx, cy - LH / 2, LW, LH, 22, C.paper, `stroke="${color}" stroke-width="3" filter="url(#shs)"`)
      + block(bx + LW / 2, cy, text, LW - 60, size, { fill: C.ink, max: 2 })
      + badge(side ? bx + LW : bx, cy - LH / 2, 22, `s${i % SERIES.length}`, String(i + 1), 24), 0.5 + i * 0.5, 0.6);
  });
  return body;
}

/** Two or three columns, each with a header icon and bullet rows. Phones stack the columns. */
export function compare(a: RichInput, box: Box): string {
  const cols = Math.min(3, Math.max(2, a.headers.length));
  const narrow = box.w <= NARROW_W;
  const top = topOf(a.title);
  const gap = 28;
  const bottom = 40;
  let body = panel(box.w, box.h, C.indigo) + heading(a.title, box.w);
  for (let c = 0; c < cols; c += 1) {
    const head = a.headers[c] ?? '';
    const bullets = a.rows.map((r) => r[c] ?? '').filter(Boolean).slice(0, 6);
    const cw = narrow ? box.w - 80 : (box.w - 80 - gap * (cols - 1)) / cols;
    const ch = narrow ? (box.h - top - bottom - gap * (cols - 1)) / cols : box.h - top - bottom;
    const x = narrow ? 40 : 40 + c * (cw + gap);
    const y = narrow ? top + c * (ch + gap) : top;
    const HB = narrow ? 84 : 130;
    const color = deep(c);
    const icon0 = HEAD_ICONS[c % HEAD_ICONS.length];
    let card = rr(x, y, cw, ch, 26, C.paper, `stroke="${C.line}" stroke-width="2" filter="url(#sh)"`)
      + rr(x, y, cw, HB, 26, grad(c))
      + rr(x, y + HB - 26, cw, 26, 0, grad(c));
    if (narrow) {
      const size = fitSize(head, cw - 170, HB - 24, SIZES);
      card += ci(x + 58, y + HB / 2, 28, '#ffffff', 'filter="url(#shs)"')
        + `<g transform="translate(${num(x + 58)} ${num(y + HB / 2)}) scale(0.9)">${icon(icon0, 0, 0, 40, color)}</g>`
        + block(x + (cw + 120) / 2, y + HB / 2, head, cw - 170, size, { fill: '#ffffff', max: 2, weight: 800 });
    } else {
      const size = fitSize(head, cw - 40, 40, SIZES);
      card += ci(x + cw / 2, y + 44, 32, '#ffffff', 'filter="url(#shs)"')
        + `<g transform="translate(${num(x + cw / 2)} ${num(y + 44)}) scale(1.1)">${icon(icon0, 0, 0, 40, color)}</g>`
        + block(x + cw / 2, y + 102, head, cw - 40, size, { fill: '#ffffff', max: 1, weight: 800 });
    }
    const listTop = y + HB + 24;
    const rowH = Math.min(narrow ? 84 : 96, (y + ch - 18 - listTop) / Math.max(1, bullets.length));
    bullets.forEach((b, j) => {
      const cy = listTop + rowH * (j + 0.5);
      const bs = fitSize(b, cw - 130, rowH - 14, SIZES);
      const lines = wrapText(b, cw - 130, bs).slice(0, 2);
      card += fade(ci(x + 34, cy, 10, color)
        + lines.map((l, k) => tx(x + cw / 2 + 18, cy + (k - (lines.length - 1) / 2) * bs * 1.3 + bs * 0.35, l, { size: bs, fill: C.ink, anchor: 'middle', weight: 700 })).join(''), 0.9 + c * 0.35 + j * 0.22, 0.5);
    });
    body += fade(card, 0.3 + c * 0.35, 0.6);
  }
  return body;
}

/** Flip cards: the front shows first, then each card turns over to show its back. */
export function flashcards(a: RichInput, box: Box): string {
  const cards = a.rows.map((r) => [r[0] ?? '', r[1] ?? ''] as const).filter(([f]) => f.trim()).slice(0, 6);
  const narrow = box.w <= NARROW_W;
  const top = topOf(a.title);
  const gap = 28;
  const bottom = 40;
  // Columns follow the width: three columns only when each card keeps about 260 units, so words are never broken in a narrow region.
  const fit = Math.floor((box.w - 80 + gap) / (260 + gap));
  const cols = narrow ? 1 : Math.max(1, Math.min(3, cards.length, fit));
  const rowsN = Math.max(1, Math.ceil(cards.length / cols));
  const cw = (box.w - 80 - gap * (cols - 1)) / cols;
  const ch = Math.min(320, (box.h - top - bottom - gap * (rowsN - 1)) / rowsN);
  const ar = hasAr(cards.map((c) => c.join(' ')).join(' '));
  let body = panel(box.w, box.h, C.violet) + heading(a.title, box.w);
  cards.forEach(([front, back], k) => {
    const cx = 40 + (k % cols) * (cw + gap) + cw / 2;
    const cy = top + Math.floor(k / cols) * (ch + gap) + ch / 2;
    const hw = cw / 2;
    const hh = ch / 2;
    const fs = fitSize(front, cw - 90, ch - 110, [40, 38, 36, 34, 32, 30, 28, 26, 24, 22]);
    const bs = fitSize(back, cw - 90, ch - 110, [36, 34, 32, 30, 28, 26, 24, 22]);
    const frontSvg = rr(-hw, -hh, cw, ch, 26, grad(k), 'filter="url(#sh)"')
      + tx(0, -hh + 48, ar ? 'سؤال' : 'Question', { size: 24, fill: '#ffffff', weight: 800 })
      + block(0, 16, front, cw - 90, fs, { fill: '#ffffff', max: 3, weight: 800 });
    const backSvg = rr(-hw, -hh, cw, ch, 26, C.paper, `stroke="${deep(k)}" stroke-width="5"`)
      + `<g transform="translate(0 ${num(-hh + 50)}) scale(0.9)">${icon('check', 0, 0, 40, deep(k))}</g>`
      + tx(0, -hh + 100, ar ? 'الإجابة' : 'Answer', { size: 24, fill: deep(k), weight: 800 })
      + block(0, 24, back, cw - 90, bs, { fill: C.ink, max: 3, weight: 700 });
    const flip = 2.2 + k * 1.0;
    body += fade(`<g transform="translate(${num(cx)} ${num(cy)})">`
      + `<g><animateTransform attributeName="transform" type="scale" values="1 1;0.02 1" begin="${at(flip)}" dur="0.5s" fill="freeze"/>${frontSvg}</g>`
      + `<g><animateTransform attributeName="transform" type="scale" values="0.02 1;1 1" begin="${at(flip + 0.5)}" dur="0.5s" fill="freeze"/>`
      + `<g opacity="0"><animate attributeName="opacity" values="0;1" begin="${at(flip + 0.5)}" dur="0.01s" fill="freeze"/>${backSvg}</g></g>`
      + '</g>', 0.3 + k * 0.25, 0.6);
  });
  return body;
}

/** A big term with its icon, a definition card and an example card. Single column. */
export function hero(a: RichInput, box: Box): string {
  const kicker = a.headers[0] ? a.title ?? '' : '';
  const term = (a.headers[0] || a.title || '').trim();
  const definition = a.items[0] ?? '';
  const example = a.items[1] ?? '';
  const ar = hasAr(`${term} ${definition} ${example}`);
  const W = box.w - 120;
  const cx = box.w / 2;
  let body = panel(box.w, box.h, C.violet);
  let y = 40;
  if (kicker) {
    const kw = Math.min(W, 150 + kicker.length * 14);
    body += fade(rr(cx - kw / 2, y, kw, 46, 23, C.violetLight) + tx(cx, y + 31, kicker, { size: 24, fill: C.violet, weight: 800 }), 0.2, 0.5);
    y += 68;
  }
  body += fade(ci(cx, y + 50, 50, grad(6), 'filter="url(#sh)"') + icon('bulb', cx, y + 50, 56, '#ffffff'), 0.3, 0.6);
  y += 118;
  const ts = fitSize(term, W, Math.max(60, (box.h - y) * 0.3), [96, 88, 80, 72, 64, 56, 48, 44, 40, 36, 32]);
  const termLines = wrapText(term, W, ts).slice(0, 2);
  body += fade(termLines.map((l, i) => tx(cx, y + ts + i * ts * 1.25, l, { size: ts, fill: C.violet, weight: 800 })).join(''), 0.6, 0.6);
  y += termLines.length * ts * 1.25 + 10;
  body += fade(pl([{ x: cx - 90, y: y + 10 }, { x: cx + 90, y: y + 10 }], C.violetMid, 6), 0.9, 0.5);
  y += 40;
  const exReserve = example ? 170 : 0;
  const ds = fitSize(definition, W - 80, box.h - y - exReserve - 60, [34, 32, 30, 28, 26, 24, 22]);
  const dl = wrapText(definition, W - 80, ds).slice(0, 4);
  const dh = dl.length * ds * 1.4 + 44;
  body += fade(rr(60, y, box.w - 120, dh, 26, C.violetPale, `stroke="${C.violetLight}" stroke-width="3"`)
    + dl.map((l, i) => tx(cx, y + 22 + ds + i * ds * 1.4, l, { size: ds, fill: C.ink, weight: 700 })).join(''), 1.0, 0.6);
  y += dh + 22;
  if (example) {
    const es = fitSize(example, W - 100, box.h - y - 74, [30, 28, 26, 24, 22]);
    const el = wrapText(example, W - 100, es).slice(0, 3);
    const eh = el.length * es * 1.4 + 74;
    body += fade(rr(60, y, box.w - 120, eh, 26, C.amberPale, `stroke="${C.amberLight}" stroke-width="3"`)
      + tx(cx, y + 36, ar ? 'مثال' : 'Example', { size: 24, fill: C.amber, weight: 800 })
      + el.map((l, i) => tx(cx, y + 62 + es + i * es * 1.4, l, { size: es, fill: C.ink, weight: 600 })).join(''), 1.6, 0.6);
  }
  return body;
}

/** Counts a number up from 0 with discrete frames (SMIL). Other text is shown as it is. */
function counter(value: string, x: number, y: number, size: number, t0: number, dur: number): string {
  const ascii = value.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));
  const m = /\d+(?:\.\d+)?/.exec(ascii);
  if (!m) return tx(x, y, value, { size, fill: '#ffffff', weight: 800 });
  const arabic = /[٠-٩]/.test(value);
  const prefix = value.slice(0, m.index);
  const suffix = value.slice(m.index + m[0].length);
  const target = Number(m[0]);
  const dec = m[0].includes('.') ? 1 : 0;
  const steps = 12;
  const step = dur / steps;
  let out = '';
  for (let k = 0; k <= steps; k += 1) {
    let s = ((target * k) / steps).toFixed(dec);
    if (arabic) s = s.replace(/\d/g, (d) => String.fromCharCode(0x0660 + Number(d)));
    const last = k === steps;
    out += `<g opacity="0"><animate attributeName="opacity" values="0;1;1" keyTimes="0;0.01;1" begin="${at(t0 + k * step)}" dur="${num(step)}s" fill="${last ? 'freeze' : 'remove'}"/>`
      + tx(x, y, `${prefix}${s}${suffix}`, { size, fill: '#ffffff', weight: 800 }) + '</g>';
  }
  return out;
}

/** Up to four big stat tiles, each counting up to its number, with a caption. */
export function stats(a: RichInput, box: Box): string {
  const tiles = a.rows.map((r) => [r[0] ?? '', r[1] ?? ''] as const).filter(([v]) => v.trim()).slice(0, 4);
  const narrow = box.w <= NARROW_W;
  const top = topOf(a.title);
  const gap = 24;
  const bottom = 40;
  const n = Math.max(1, tiles.length);
  const cols = narrow ? (n === 4 ? 2 : 1) : n;
  const rowsN = Math.ceil(n / cols);
  const cw = (box.w - 80 - gap * (cols - 1)) / cols;
  const ch = (box.h - top - bottom - gap * (rowsN - 1)) / rowsN;
  let body = panel(box.w, box.h, C.rose) + heading(a.title, box.w);
  tiles.forEach(([value, caption], k) => {
    const x = 40 + (k % cols) * (cw + gap);
    const y = top + Math.floor(k / cols) * (ch + gap);
    const vs = Math.round(Math.max(40, Math.min(120, ch * 0.4, ((cw - 60) / Math.max(3, value.length)) * 1.7)));
    const cs = fitSize(caption, cw - 60, ch * 0.3, [30, 28, 26, 24, 22]);
    const capLines = wrapText(caption, cw - 60, cs).slice(0, 2);
    const vy = y + ch * 0.12 + vs;
    body += fade(rr(x, y, cw, ch, 26, grad(k), 'filter="url(#sh)"')
      + ci(x + cw - 34, y + 34, 56, '#ffffff', 'fill-opacity="0.14"')
      + counter(value, x + cw / 2, vy, vs, 0.5 + k * 0.3, 1.4)
      + capLines.map((l, i) => tx(x + cw / 2, vy + cs * 1.8 + i * cs * 1.3, l, { size: cs, fill: '#ffffff', weight: 700 })).join(''), 0.3 + k * 0.3, 0.6);
  });
  return body;
}
