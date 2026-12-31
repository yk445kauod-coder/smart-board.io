import { C, FONT_AR, FONT_LATIN, SERIES } from './palette';

/**
 * Small SVG toolkit for teacher visuals. Every visual is a standalone SVG document
 * that the board shows as a picture. All text goes through esc(), so model text can
 * never inject markup. Animation uses SMIL, which browsers run inside SVG pictures.
 */

/** Smallest font any visual draws, in board units (= on-screen pixels at 100%). */
export const MIN_FONT = 26;

export const esc = (value: unknown): string => String(value ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#39;');

export const num = (v: number): string => (Number.isFinite(v) ? String(Math.round(v * 100) / 100) : '0');
export const hasAr = (s: string): boolean => /[؀-ۿ]/.test(s);
export const fsz = (size: number): number => Math.max(MIN_FONT, Math.round(size));
export const at = (t: number): string => `${Math.max(0, t).toFixed(2)}s`;
export const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
export const rad = (deg: number): number => (deg * Math.PI) / 180;

const COMMON_DEFS = '<filter id="sh" x="-30%" y="-30%" width="160%" height="170%"><feDropShadow dx="0" dy="10" stdDeviation="9" flood-color="#0f172a" flood-opacity="0.16"/></filter>'
  + '<filter id="shs" x="-30%" y="-30%" width="160%" height="170%"><feDropShadow dx="0" dy="4" stdDeviation="4" flood-color="#0f172a" flood-opacity="0.14"/></filter>';

export function svgDoc(w: number, h: number, body: string, extraDefs = ''): string {
  const W = Math.max(1, Math.round(w));
  const H = Math.max(1, Math.round(h));
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs>${COMMON_DEFS}${extraDefs}</defs>${body}</svg>`;
}

export const svgDataUrl = (svg: string): string => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

export function grad(id: string, from: string, to: string, vertical = true): string {
  const dir = vertical ? 'x1="0" y1="0" x2="0" y2="1"' : 'x1="0" y1="0" x2="1" y2="0"';
  return `<linearGradient id="${id}" ${dir}><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient>`;
}

/** Gradients for the whole series palette: ids g0..g6 (light to deep). */
export function seriesGrads(): string {
  return SERIES.map(([light, deep], i) => grad(`s${i}`, light, deep)).join('');
}

export function arrowMarker(id: string, color: string): string {
  return `<marker id="${id}" viewBox="0 0 20 20" refX="16" refY="10" markerWidth="18" markerHeight="18" markerUnits="userSpaceOnUse" orient="auto"><path d="M0,2 L18,10 L0,18 z" fill="${color}"/></marker>`;
}

/** White rounded card with a soft shadow and a coloured accent edge. Inset so the shadow shows. */
export function panel(w: number, h: number, accent: string = C.teal): string {
  const x = 16;
  const y = 16;
  const pw = Math.max(10, w - 32);
  const ph = Math.max(10, h - 32);
  return `<rect x="${x}" y="${y}" width="${num(pw)}" height="${num(ph)}" rx="28" fill="${C.paper}" filter="url(#sh)"/>`
    + `<rect x="${x}" y="${y + 18}" width="10" height="${num(Math.max(10, ph - 36))}" rx="5" fill="${accent}"/>`;
}

export const rr = (x: number, y: number, w: number, h: number, r: number, fill: string, extra = ''): string =>
  `<rect x="${num(x)}" y="${num(y)}" width="${num(w)}" height="${num(h)}" rx="${num(r)}" fill="${fill}" ${extra}/>`;

export const ci = (cx: number, cy: number, r: number, fill: string, extra = ''): string =>
  `<circle cx="${num(cx)}" cy="${num(cy)}" r="${num(r)}" fill="${fill}" ${extra}/>`;

export const ln = (x1: number, y1: number, x2: number, y2: number, stroke: string, width = 4, extra = ''): string =>
  `<line x1="${num(x1)}" y1="${num(y1)}" x2="${num(x2)}" y2="${num(y2)}" stroke="${stroke}" stroke-width="${num(width)}" stroke-linecap="round" ${extra}/>`;

export const pl = (pts: Array<{ x: number; y: number }>, stroke: string, width: number, extra = ''): string =>
  `<polyline points="${pts.map((p) => `${num(p.x)},${num(p.y)}`).join(' ')}" fill="none" stroke="${stroke}" stroke-width="${num(width)}" stroke-linejoin="round" stroke-linecap="round" ${extra}/>`;

export const pg = (pts: Array<{ x: number; y: number }>, fill: string, extra = ''): string =>
  `<polygon points="${pts.map((p) => `${num(p.x)},${num(p.y)}`).join(' ')}" fill="${fill}" ${extra}/>`;

export const pth = (d: string, attrs: string): string => `<path d="${d}" ${attrs}/>`;

export interface TxOpt {
  size?: number;
  fill?: string;
  weight?: number;
  anchor?: 'start' | 'middle' | 'end';
  latin?: boolean;
}

/** One line of text. Arabic gets the Arabic font and right-to-left direction. */
export function tx(x: number, y: number, value: string, opt: TxOpt = {}): string {
  const rtl = hasAr(value);
  const font = rtl && !opt.latin ? FONT_AR : FONT_LATIN;
  return `<text x="${num(x)}" y="${num(y)}" font-family="${esc(font)}" font-size="${fsz(opt.size ?? 28)}" font-weight="${opt.weight ?? 600}" fill="${opt.fill ?? C.ink}" text-anchor="${opt.anchor ?? 'middle'}"${rtl ? ' direction="rtl"' : ''}>${esc(value)}</text>`;
}

/** Greedy word wrap. Character width is estimated generously so lines never run past the box. */
export function wrapText(value: string, width: number, size: number): string[] {
  const perChar = size * (hasAr(value) ? 0.56 : 0.6);
  const max = Math.max(1, Math.floor(width / perChar));
  const out: string[] = [];
  for (const para of String(value).split(/\n/)) {
    let cur = '';
    for (const word of para.trim().split(/\s+/).filter(Boolean)) {
      let w = word;
      while (w.length > max) {
        if (cur) { out.push(cur); cur = ''; }
        out.push(w.slice(0, max));
        w = w.slice(max);
      }
      if (!cur) cur = w;
      else if (cur.length + 1 + w.length <= max) cur += ` ${w}`;
      else { out.push(cur); cur = w; }
    }
    out.push(cur);
  }
  return out.length > 0 ? out : [''];
}

export interface ParaOpt extends TxOpt {
  lh?: number;
  maxLines?: number;
  align?: 'start' | 'middle' | 'end';
}

/** Wrapped text block whose top-left is (x, y) in a box of the given width. Returns its height. */
export function para(x: number, y: number, value: string, width: number, opt: ParaOpt = {}): { svg: string; h: number; lines: number } {
  const size = fsz(opt.size ?? 28);
  const lh = opt.lh ?? 1.4;
  const rtl = hasAr(value);
  const align = opt.align ?? (rtl ? 'end' : 'start');
  let lines = wrapText(value, width, size);
  if (opt.maxLines && lines.length > opt.maxLines) {
    lines = lines.slice(0, opt.maxLines);
    const last = lines[opt.maxLines - 1];
    lines[opt.maxLines - 1] = `${last.slice(0, Math.max(0, last.length - 1))}…`;
  }
  const ax = align === 'end' ? x + width : align === 'middle' ? x + width / 2 : x;
  const font = rtl && !opt.latin ? FONT_AR : FONT_LATIN;
  const svg = lines.map((line, i) => `<text x="${num(ax)}" y="${num(y + size + i * size * lh)}" font-family="${esc(font)}" font-size="${size}" font-weight="${opt.weight ?? 600}" fill="${opt.fill ?? C.ink}" text-anchor="${align === 'end' ? 'end' : align === 'middle' ? 'middle' : 'start'}"${rtl ? ' direction="rtl"' : ''}>${esc(line)}</text>`).join('');
  return { svg, h: lines.length * size * lh + size * 0.2, lines: lines.length };
}

/** Largest font (from the list, else 22) whose wrapped text fits the height. */
export function fitSize(value: string, width: number, maxH: number, sizes: number[] = [30, 28, 26, 24, 22]): number {
  for (const s of sizes) {
    const lines = wrapText(value, width, fsz(s)).length;
    if (lines * fsz(s) * 1.4 + fsz(s) * 0.2 <= maxH) return fsz(s);
  }
  return MIN_FONT;
}

/** Fade (and optionally rise) a group in at time t. The group starts invisible. */
export function fade(body: string, t: number, dur = 0.6, rise = 0): string {
  const move = rise
    ? `<animateTransform attributeName="transform" type="translate" values="0 ${num(rise)};0 0" begin="${at(t)}" dur="${dur}s" fill="freeze"/>`
    : '';
  return `<g opacity="0"><animate attributeName="opacity" values="0;1" begin="${at(t)}" dur="${dur}s" fill="freeze"/>${move}${body}</g>`;
}

/** A path that draws itself on from t (pathLength normalised to 1). */
export function drawPath(d: string, attrs: string, t: number, dur = 1.2): string {
  return `<path d="${d}" pathLength="1" stroke-dasharray="1 1" stroke-dashoffset="1" ${attrs}><animate attributeName="stroke-dashoffset" values="1;0" begin="${at(t)}" dur="${dur}s" fill="freeze"/></path>`;
}

/** Simple vector glyphs drawn centred on (cx, cy) inside a circle badge of size s. */
export function icon(kind: 'check' | 'star' | 'bulb' | 'leaf' | 'cross' | 'bolt', cx: number, cy: number, s: number, color: string): string {
  const k = s / 40;
  const head = `<g transform="translate(${num(cx)} ${num(cy)}) scale(${num(k)})">`;
  let inner = '';
  if (kind === 'check') {
    inner = `<path d="M-12,0 L-4,9 L13,-10" fill="none" stroke="${color}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>`;
  } else if (kind === 'cross') {
    inner = `<path d="M-9,-9 L9,9 M9,-9 L-9,9" fill="none" stroke="${color}" stroke-width="6" stroke-linecap="round"/>`;
  } else if (kind === 'star') {
    const pts: Array<{ x: number; y: number }> = [];
    for (let i = 0; i < 10; i += 1) {
      const r = i % 2 === 0 ? 16 : 7;
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      pts.push({ x: r * Math.cos(a), y: r * Math.sin(a) });
    }
    inner = pg(pts, color, 'stroke-linejoin="round" stroke="' + color + '" stroke-width="2"');
  } else if (kind === 'bulb') {
    inner = `<circle cx="0" cy="-4" r="13" fill="${color}"/><rect x="-6" y="7" width="12" height="9" rx="3" fill="${color}"/>`;
  } else if (kind === 'leaf') {
    inner = `<path d="M-14,12 C-14,-8 2,-16 16,-14 C16,2 4,14 -14,12 Z" fill="${color}"/><path d="M-12,10 L8,-8" stroke="#ffffff" stroke-width="2.5" opacity="0.7"/>`;
  } else {
    inner = `<path d="M4,-16 L-8,2 L0,2 L-4,16 L8,-2 L0,-2 Z" fill="${color}"/>`;
  }
  return `${head}${inner}</g>`;
}

/** Circle badge with a gradient fill (grad id must exist in the document) and a centred label. */
export function badge(cx: number, cy: number, r: number, gradId: string, label: string, size = 26, fill = '#ffffff'): string {
  return `<circle cx="${num(cx)}" cy="${num(cy)}" r="${num(r)}" fill="url(#${gradId})" filter="url(#shs)"/>`
    + tx(cx, cy + size * 0.36, label, { size, fill, weight: 800 });
}

export { C, SERIES };
