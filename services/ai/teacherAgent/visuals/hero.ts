import { C } from './palette';
import { fade, fitSize, num, svgDoc, tx } from './svgKit';

/**
 * Hero picture frame. The picture itself is a separate board image placed inside
 * `pictureRect`. This module draws the card behind it (shadow and caption band) and an
 * overlay that masks the picture corners into rounded ones (a white frame with a
 * rounded hole). A vector emblem is used when no picture loads.
 */

export interface FrameGeometry {
  w: number;
  h: number;
  pad: number;
  capH: number;
  pictureRect: { x: number; y: number; w: number; h: number };
}

export function frameGeometry(w: number, h: number, hasCaption: boolean): FrameGeometry {
  const pad = 22;
  const capH = hasCaption ? 76 : 0;
  return {
    w,
    h,
    pad,
    capH,
    pictureRect: { x: pad, y: pad, w: w - 2 * pad, h: h - 2 * pad - capH },
  };
}

/** Backdrop card with a soft shadow and a caption band. Drawn underneath the picture. */
export function frameBackdrop(g: FrameGeometry, caption?: string): string {
  const cap = caption
    ? tx(g.w / 2, g.h - g.capH / 2 + 10, caption, { size: fitSize(caption, g.w - 80, g.capH - 20, [28, 26, 24, 22]), fill: C.ink, weight: 700 })
    : '';
  return svgDoc(g.w, g.h,
    `<rect x="${g.pad / 2}" y="${g.pad / 2}" width="${num(g.w - g.pad)}" height="${num(g.h - g.pad)}" rx="30" fill="#ffffff" filter="url(#sh)"/>`
    + (caption ? `<rect x="${g.pad / 2}" y="${num(g.h - g.capH - g.pad / 2)}" width="${num(g.w - g.pad)}" height="${num(g.capH)}" rx="0" fill="${C.tealPale}"/>` : '')
    + cap);
}

/** Overlay: white everywhere except a rounded window over the picture, so its corners look rounded. */
export function frameOverlay(g: FrameGeometry): string {
  const r = g.pictureRect;
  const outer = `M0,0 H${num(g.w)} V${num(g.h)} H0 Z`;
  const inner = `M${num(r.x + 24)},${num(r.y)} H${num(r.x + r.w - 24)} Q${num(r.x + r.w)},${num(r.y)} ${num(r.x + r.w)},${num(r.y + 24)} V${num(r.y + r.h - 24)} Q${num(r.x + r.w)},${num(r.y + r.h)} ${num(r.x + r.w - 24)},${num(r.y + r.h)} H${num(r.x + 24)} Q${num(r.x)},${num(r.y + r.h)} ${num(r.x)},${num(r.y + r.h - 24)} V${num(r.y + 24)} Q${num(r.x)},${num(r.y)} ${num(r.x + 24)},${num(r.y)} Z`;
  return svgDoc(g.w, g.h, `<path d="${outer} ${inner}" fill="#ffffff" fill-rule="evenodd"/>`);
}

export type Emblem = 'plant' | 'atom' | 'book' | 'bulb';

/** Keyword matcher for the emblem used when no picture loads. Arabic and English words. */
export function pickEmblem(text: string): Emblem {
  const t = String(text ?? '').toLowerCase();
  if (/(نبات|زرع|شجر|بذر|ورق|plant|leaf|tree|flower|garden|photosynth|biology|حيو|اخضر)/.test(t)) return 'plant';
  if (/(ذر[ةه]|كيمياء|كهرب|atom|chem|molecule|physics|فيزياء|جزيء|مادة)/.test(t)) return 'atom';
  if (/(كتاب|قراء|درس|قصة|لغة|book|read|story|lesson|language|تاريخ|history)/.test(t)) return 'book';
  return 'bulb';
}

function emblemSvg(kind: Emblem, cx: number, cy: number, s: number): string {
  const k = s / 200;
  const g = (inner: string): string => `<g transform="translate(${num(cx)} ${num(cy)}) scale(${num(k)})">${inner}</g>`;
  if (kind === 'plant') {
    return g(`<path d="M0,-40 C0,-40 0,40 0,80" stroke="${C.green}" stroke-width="12" fill="none" stroke-linecap="round"/>`
      + `<path d="M0,-10 C-60,-20 -70,-80 -60,-100 C-10,-90 0,-50 0,-10 Z" fill="${C.greenMid}"/>`
      + `<path d="M0,10 C60,0 74,-50 64,-70 C18,-62 0,-30 0,10 Z" fill="${C.green}"/>`
      + `<path d="M-50,80 L50,80 L38,130 L-38,130 Z" fill="${C.amber}"/>`);
  }
  if (kind === 'atom') {
    return g(`<g fill="none" stroke="${C.indigo}" stroke-width="10"><ellipse rx="110" ry="40"/><ellipse rx="110" ry="40" transform="rotate(60)"/><ellipse rx="110" ry="40" transform="rotate(-60)"/></g>`
      + `<circle r="26" fill="${C.rose}"/><circle cx="96" cy="-6" r="12" fill="${C.sky}"/><circle cx="-60" cy="-74" r="12" fill="${C.sky}"/>`);
  }
  if (kind === 'book') {
    return g(`<path d="M-110,-60 Q-40,-80 0,-50 Q40,-80 110,-60 L110,70 Q40,50 0,80 Q-40,50 -110,70 Z" fill="${C.indigo}"/>`
      + `<path d="M0,-50 L0,80" stroke="${C.indigoLight}" stroke-width="6"/>`);
  }
  return g(`<circle cy="-20" r="70" fill="${C.amber}"/><rect x="-34" y="46" width="68" height="34" rx="10" fill="${C.amberLight}"/>`
    + `<path d="M-24,80 H24" stroke="${C.amber}" stroke-width="10" stroke-linecap="round"/>`);
}

/** Vector fallback picture: soft gradient background with a large emblem, used inside the frame. */
export function heroFallback(g: FrameGeometry, description: string, caption?: string): string {
  const r = g.pictureRect;
  const kind = pickEmblem(`${description} ${caption ?? ''}`);
  const bg = kind === 'plant' ? [C.tealPale, C.tealLight] : kind === 'atom' ? [C.indigoPale, C.indigoLight] : kind === 'book' ? [C.skyPale, C.skyLight] : [C.amberPale, C.amberLight];
  const defs = `<linearGradient id="hg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${bg[0]}"/><stop offset="1" stop-color="${bg[1]}"/></linearGradient>`;
  const body = `<rect x="${num(r.x)}" y="${num(r.y)}" width="${num(r.w)}" height="${num(r.h)}" fill="url(#hg)"/>`
    + fade(emblemSvg(kind, r.x + r.w / 2, r.y + r.h / 2, Math.min(r.w, r.h) * 0.62), 0.2, 0.8, 16);
  const doc = svgDoc(g.w, g.h, body, defs);
  return doc;
}

