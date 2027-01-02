/**
 * Glyph outlines for r3Dfr (Realtime 3D Frame-by-Frame Rendering) text. The browser shapes the text when it draws it on a 2D canvas (Arabic joining, marks
 * and right-to-left order come from the browser's own text engine). The filled pixels are then traced into closed
 * loops, simplified, and grouped into outer outlines with the holes inside them (the counter of an "o", say).
 * No font parser and no new dependency. Pure apart from the canvas drawing, so the tracing is unit-tested in node.
 */
import type { Pt } from './mesh';

/** The part of a 2D canvas this module uses (DOM or OffscreenCanvas). */
export interface TextCanvas {
  width: number;
  height: number;
  getContext(id: '2d'): CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null;
}

export interface GlyphMask {
  mask: Uint8Array;
  w: number;
  h: number;
}

export interface OutlineGroup {
  outer: Pt[];
  holes: Pt[][];
}

/** Text is drawn this large, then traced; the trace is simplified to about 1 px at this size. */
const DRAW_PX = 240;
const MAX_WIDTH = 2600;
const PAD = 16;
const SIMPLIFY_PX = 1.1;

/** The bundled font files (public/fonts) r3Dfr text is drawn with. Arabic uses the bundled Cairo Arabic file, Latin the Cairo Latin one. */
export const BUNDLED_FONT_FILES = {
  arabic: 'fonts/cairo/cairo-arabic-700-normal.woff2',
  latin: 'fonts/cairo/cairo-latin-700-normal.woff2',
} as const;
export const ARABIC_FAMILY = 'R3dfr Cairo Arabic';
export const LATIN_FAMILY = 'R3dfr Cairo Latin';

interface FaceSet {
  add(face: unknown): void;
}

interface FontEnv {
  fetch: (url: string) => Promise<{ ok: boolean; arrayBuffer(): Promise<ArrayBuffer> }>;
  FontFace: new (family: string, source: ArrayBuffer) => { load(): Promise<unknown> };
  /** A worker has self.fonts; a page has only document.fonts. */
  fonts?: FaceSet;
  document?: { fonts: FaceSet };
}

let fontsReady: Promise<void> | null = null;

/**
 * Loads the bundled Cairo files into the page or worker font set, once, so canvas text uses them and never a system
 * font. Rejects when a file is missing; a later call tries again.
 */
export function loadBundledFonts(baseUrl = '/'): Promise<void> {
  if (!fontsReady) {
    const env = globalThis as unknown as FontEnv;
    const one = async (family: string, file: string): Promise<void> => {
      const res = await env.fetch(baseUrl + file);
      if (!res.ok) throw new Error(`bundled font missing: ${file}`);
      const faces = env.fonts ?? env.document?.fonts;
      if (!faces) throw new Error('no font set in this context');
      const face = new env.FontFace(family, await res.arrayBuffer());
      await face.load();
      faces.add(face);
    };
    fontsReady = Promise.all([one(ARABIC_FAMILY, BUNDLED_FONT_FILES.arabic), one(LATIN_FAMILY, BUNDLED_FONT_FILES.latin)]).then(
      () => undefined,
      (e) => {
        fontsReady = null;
        throw e;
      },
    );
  }
  return fontsReady;
}

/** Font stack and direction: Arabic script goes right to left with the bundled Arabic file first. */
export function fontFor(text: string): { family: string; rtl: boolean } {
  const rtl = /[؀-ۿݐ-ݿࢠ-ࣿﭐ-﷿ﹰ-﻿]/.test(text);
  return rtl
    ? { family: `"${ARABIC_FAMILY}", "${LATIN_FAMILY}", sans-serif`, rtl: true }
    : { family: `"${LATIN_FAMILY}", "${ARABIC_FAMILY}", sans-serif`, rtl: false };
}

/** Draws the text in white on transparent and returns the filled pixels cropped to the glyphs. Null when empty. */
export function rasteriseText(text: string, makeCanvas: (w: number, h: number) => TextCanvas): GlyphMask | null {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return null;
  const { family, rtl } = fontFor(clean);
  const probe = makeCanvas(4, 4).getContext('2d');
  if (!probe) return null;
  probe.font = `${DRAW_PX}px ${family}`;
  const measured = probe.measureText(clean).width;
  if (!(measured > 0)) return null;
  const px = Math.max(48, Math.min(DRAW_PX, Math.floor((DRAW_PX * (MAX_WIDTH - 2 * PAD)) / measured)));
  const W = Math.min(MAX_WIDTH, Math.ceil((measured * px) / DRAW_PX) + 2 * PAD);
  const H = Math.ceil(px * 1.7);
  const canvas = makeCanvas(W, H);
  const g = canvas.getContext('2d');
  if (!g) return null;
  g.clearRect(0, 0, W, H);
  g.font = `${px}px ${family}`;
  g.direction = rtl ? 'rtl' : 'ltr';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#ffffff';
  g.fillText(clean, W / 2, H / 2);
  const data = g.getImageData(0, 0, W, H).data;
  const full = new Uint8Array(W * H);
  let x0 = W;
  let y0 = H;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (data[(y * W + x) * 4 + 3]! >= 128) {
        full[y * W + x] = 1;
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0) return null;
  const w = x1 - x0 + 3;
  const h = y1 - y0 + 3;
  const mask = new Uint8Array(w * h);
  for (let y = 0; y < h - 2; y++) {
    for (let x = 0; x < w - 2; x++) mask[(y + 1) * w + x + 1] = full[(y + y0) * W + x + x0]!;
  }
  return { mask, w, h };
}

/**
 * Traces the boundary of every filled region. Each boundary edge keeps the fill on one side, so the loops come out
 * as closed polygons on the pixel grid (corners at integer positions). Loops shorter than 4 edges are dropped.
 */
export function traceMask(mask: Uint8Array, w: number, h: number): Pt[][] {
  const inside = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < w && y < h && mask[y * w + x] === 1;
  const vkey = (x: number, y: number): number => y * (w + 1) + x;
  const edges: [number, number, number, number][] = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!inside(x, y)) continue;
      if (!inside(x, y - 1)) edges.push([x, y, x + 1, y]);
      if (!inside(x + 1, y)) edges.push([x + 1, y, x + 1, y + 1]);
      if (!inside(x, y + 1)) edges.push([x + 1, y + 1, x, y + 1]);
      if (!inside(x - 1, y)) edges.push([x, y + 1, x, y]);
    }
  }
  const outgoing = new Map<number, number[]>();
  edges.forEach((e, i) => {
    const k = vkey(e[0], e[1]);
    const list = outgoing.get(k);
    if (list) list.push(i);
    else outgoing.set(k, [i]);
  });
  const used = new Uint8Array(edges.length);
  const loops: Pt[][] = [];
  for (let i = 0; i < edges.length; i++) {
    if (used[i]) continue;
    const loop: Pt[] = [];
    let e = i;
    while (!used[e]) {
      used[e] = 1;
      const [ax, ay, bx, by] = edges[e]!;
      loop.push([ax, ay]);
      const next = (outgoing.get(vkey(bx, by)) ?? []).find((c) => !used[c]);
      if (next === undefined) break;
      e = next;
    }
    if (loop.length >= 4) loops.push(loop);
  }
  return loops;
}

function segDist(p: Pt, a: Pt, b: Pt): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len2 = dx * dx + dy * dy;
  let t = len2 === 0 ? 0 : ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}

/** Douglas-Peucker on an open polyline. */
function rdp(p: Pt[], eps: number): Pt[] {
  const n = p.length;
  if (n < 3) return p.slice();
  const keep = new Uint8Array(n);
  keep[0] = 1;
  keep[n - 1] = 1;
  const stack: [number, number][] = [[0, n - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!;
    let maxD = 0;
    let idx = -1;
    for (let i = a + 1; i < b; i++) {
      const d = segDist(p[i]!, p[a]!, p[b]!);
      if (d > maxD) {
        maxD = d;
        idx = i;
      }
    }
    if (idx >= 0 && maxD > eps) {
      keep[idx] = 1;
      stack.push([a, idx], [idx, b]);
    }
  }
  return p.filter((_, i) => keep[i] === 1);
}

/** Simplifies a closed loop: split at the point farthest from the first one, then simplify both halves. */
export function simplifyLoop(loop: Pt[], eps: number): Pt[] {
  if (loop.length < 8) return loop.slice();
  let m = 0;
  let best = -1;
  for (let i = 1; i < loop.length; i++) {
    const d = (loop[i]![0] - loop[0]![0]) ** 2 + (loop[i]![1] - loop[0]![1]) ** 2;
    if (d > best) {
      best = d;
      m = i;
    }
  }
  const first = rdp(loop.slice(0, m + 1), eps);
  const second = rdp([...loop.slice(m), loop[0]!], eps);
  return [...first.slice(0, -1), ...second.slice(0, -1)];
}

export function signedArea(p: Pt[]): number {
  let a = 0;
  for (let i = 0; i < p.length; i++) {
    const [x0, y0] = p[i]!;
    const [x1, y1] = p[(i + 1) % p.length]!;
    a += x0 * y1 - x1 * y0;
  }
  return a / 2;
}

function pointInLoop(pt: Pt, poly: Pt[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i]!;
    const [xj, yj] = poly[j]!;
    if (yi > pt[1] !== yj > pt[1] && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/**
 * Groups loops by nesting depth: an even depth is an outer outline, an odd depth is a hole of the innermost outline
 * around it. Simplifies first, then drops loops with almost no area (tracing noise).
 */
export function outlineGroups(loops: Pt[][], eps: number = SIMPLIFY_PX): OutlineGroup[] {
  const simple = loops
    .map((l) => simplifyLoop(l, eps))
    .filter((l) => l.length >= 3 && Math.abs(signedArea(l)) > 2);
  simple.sort((a, b) => Math.abs(signedArea(b)) - Math.abs(signedArea(a)));
  const parent: number[] = simple.map(() => -1);
  const depth: number[] = simple.map(() => 0);
  for (let i = 0; i < simple.length; i++) {
    const probe = simple[i]![0]!;
    let bestDepth = -1;
    for (let j = 0; j < i; j++) {
      if (pointInLoop(probe, simple[j]!)) {
        depth[i] = depth[i]! + 1;
        if (depth[j]! > bestDepth) {
          bestDepth = depth[j]!;
          parent[i] = j;
        }
      }
    }
  }
  const groups: OutlineGroup[] = [];
  const groupOf = new Map<number, OutlineGroup>();
  for (let i = 0; i < simple.length; i++) {
    if (depth[i]! % 2 === 0) {
      const g: OutlineGroup = { outer: simple[i]!, holes: [] };
      groups.push(g);
      groupOf.set(i, g);
    }
  }
  for (let i = 0; i < simple.length; i++) {
    if (depth[i]! % 2 === 1 && parent[i] !== undefined && parent[i]! >= 0) {
      groupOf.get(parent[i]!)?.holes.push(simple[i]!);
    }
  }
  return groups;
}

/** Outline groups for a text string, or null when nothing can be drawn. Coordinates are in canvas pixels, y down. */
export function textOutlines(text: string, makeCanvas: (w: number, h: number) => TextCanvas): OutlineGroup[] | null {
  const mask = rasteriseText(text, makeCanvas);
  if (!mask) return null;
  const groups = outlineGroups(traceMask(mask.mask, mask.w, mask.h));
  return groups.length ? groups : null;
}
