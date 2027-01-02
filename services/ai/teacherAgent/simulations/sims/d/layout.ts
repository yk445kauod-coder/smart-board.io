/**
 * Text layout helpers for canvas cards. Each helper measures the text first,
 * shrinks it if needed, and keeps it inside a given horizontal span so it never
 * touches a drawing or runs off the card.
 */

const FAMILY = 'system-ui, Cairo, "Noto Naskh Arabic", sans-serif';

export interface FitOpts {
  size?: number;
  minSize?: number;
  weight?: number;
  color?: string;
  align?: 'left' | 'center' | 'right';
  base?: CanvasTextBaseline;
}

function clampTo(v: number, lo: number, hi: number): number {
  if (hi < lo) return lo;
  return Math.min(hi, Math.max(lo, v));
}

/** Largest font size (px, at most `size`, never below `minSize`) at which `s` fits in `maxW`. */
export function fitSize(
  ctx: CanvasRenderingContext2D,
  s: string,
  maxW: number,
  size = 13,
  minSize = 9,
  weight = 600,
): number {
  let z = size;
  ctx.font = `${weight} ${z}px ${FAMILY}`;
  while (z > minSize && ctx.measureText(s).width > maxW) {
    z = Math.max(minSize, z - 0.5);
    ctx.font = `${weight} ${z}px ${FAMILY}`;
  }
  return z;
}

/**
 * Draw `s` on the line y, kept inside the horizontal span [lo, hi]. The font
 * shrinks first, then the anchor is clamped so the text stays in the span.
 * Returns the font size used.
 */
export function fitLabel(
  ctx: CanvasRenderingContext2D,
  s: string,
  lo: number,
  hi: number,
  y: number,
  o: FitOpts = {},
): number {
  const weight = o.weight ?? 600;
  const a = lo;
  const b = Math.max(lo, hi);
  const size = fitSize(ctx, s, b - a, o.size ?? 13, o.minSize ?? 9, weight);
  ctx.font = `${weight} ${size}px ${FAMILY}`;
  const tw = ctx.measureText(s).width;
  const align = o.align ?? 'left';
  let x: number;
  if (align === 'center') x = clampTo((a + b) / 2, a + tw / 2, b - tw / 2);
  else if (align === 'right') x = clampTo(b, a + tw, b);
  else x = clampTo(a, a, b - tw);
  ctx.fillStyle = o.color ?? '#0f172a';
  ctx.textAlign = align;
  ctx.textBaseline = o.base ?? 'middle';
  ctx.fillText(s, x, y);
  return size;
}

/**
 * Coloured dot with a label. In reading-right-to-left mode the dot sits at x and
 * the text runs to its left, inside [lo, x - 10]; otherwise the text runs right,
 * inside [x + 10, hi].
 */
export function fitLegend(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  color: string,
  s: string,
  rtl: boolean,
  lo: number,
  hi: number,
  textColor = '#475569',
): void {
  ctx.beginPath();
  ctx.arc(x, y, 5, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
  if (rtl) fitLabel(ctx, s, lo, x - 10, y, { align: 'right', size: 12, weight: 600, color: textColor });
  else fitLabel(ctx, s, x + 10, hi, y, { align: 'left', size: 12, weight: 600, color: textColor });
}

/**
 * Y-axis title above a plot whose top-left corner is (x0, y0). It sits right
 * aligned just left of the plot when it fits there. Otherwise it moves to the
 * card's left edge on the line above the plot and shrinks to fit the card width.
 */
export function yTitle(
  ctx: CanvasRenderingContext2D,
  s: string,
  x0: number,
  y0: number,
  w: number,
  o: FitOpts = {},
): void {
  const weight = o.weight ?? 700;
  const size = o.size ?? 12;
  ctx.font = `${weight} ${size}px ${FAMILY}`;
  if (ctx.measureText(s).width <= x0 - 10) {
    fitLabel(ctx, s, 4, x0 - 6, y0 - 14, { ...o, size, weight, align: 'right' });
  } else {
    fitLabel(ctx, s, 6, w - 6, y0 - 14, { ...o, size, weight, align: 'left' });
  }
}
