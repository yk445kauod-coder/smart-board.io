/**
 * Small canvas helpers shared by the simulations. Everything is drawn in CSS pixels; the view
 * scales the backing store, so these helpers never need to know the device ratio.
 */

export interface Mapper {
  X: (x: number) => number;
  Y: (y: number) => number;
  /** Pixels per world unit (the same on both axes). */
  scale: number;
}

/** Map a world rectangle into the canvas, keeping the aspect ratio and centring it. */
export function fitMapper(
  w: number,
  h: number,
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  pad = 24,
): Mapper {
  const spanX = Math.max(1e-9, x1 - x0);
  const spanY = Math.max(1e-9, y1 - y0);
  const scale = Math.min((w - 2 * pad) / spanX, (h - 2 * pad) / spanY);
  const offX = (w - spanX * scale) / 2;
  const offY = (h - spanY * scale) / 2;
  return {
    scale,
    X: (x) => offX + (x - x0) * scale,
    // World y grows upwards; canvas y grows downwards.
    Y: (y) => h - offY - (y - y0) * scale,
  };
}

export function clear(ctx: CanvasRenderingContext2D, w: number, h: number, color = '#f8fafc'): void {
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, w, h);
}

export function text(
  ctx: CanvasRenderingContext2D,
  value: string,
  x: number,
  y: number,
  opts: { size?: number; color?: string; align?: CanvasTextAlign; weight?: number } = {},
): void {
  ctx.font = `${opts.weight ?? 600} ${opts.size ?? 14}px system-ui, Cairo, "Noto Naskh Arabic", sans-serif`;
  ctx.fillStyle = opts.color ?? '#0f172a';
  ctx.textAlign = opts.align ?? 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(value, x, y);
}

export function arrow(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  width = 2.5,
): void {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 2) return;
  const ux = dx / len;
  const uy = dy / len;
  const head = Math.min(12, len * 0.4);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2 - ux * head, y2 - uy * head);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - ux * head - uy * head * 0.5, y2 - uy * head + ux * head * 0.5);
  ctx.lineTo(x2 - ux * head + uy * head * 0.5, y2 - uy * head - ux * head * 0.5);
  ctx.closePath();
  ctx.fill();
}

export function bob(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(15,23,42,0.35)';
  ctx.stroke();
}

export function line(
  ctx: CanvasRenderingContext2D,
  points: ReadonlyArray<readonly [number, number]>,
  color: string,
  width = 2,
  dash: number[] = [],
): void {
  if (points.length < 2) return;
  ctx.setLineDash(dash);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  points.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.stroke();
  ctx.setLineDash([]);
}

/** Vertical bars for energies and similar quantities, drawn in a box at (x, y) of size (w, h). */
export function barChart(
  ctx: CanvasRenderingContext2D,
  bars: ReadonlyArray<{ label: string; value: number; max: number; color: string }>,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  const n = Math.max(1, bars.length);
  const slot = w / n;
  bars.forEach((b, i) => {
    const frac = b.max > 0 ? Math.min(1, Math.max(-1, b.value / b.max)) : 0;
    const bw = Math.min(42, slot * 0.6);
    const bx = x + i * slot + (slot - bw) / 2;
    const base = y + h;
    const zeroY = base - h * 0.0;
    const bh = Math.abs(frac) * h;
    ctx.fillStyle = b.color;
    ctx.fillRect(bx, frac >= 0 ? zeroY - bh : zeroY, bw, bh);
    ctx.strokeStyle = 'rgba(15,23,42,0.25)';
    ctx.strokeRect(bx, base - h, bw, h);
    text(ctx, b.label, bx + bw / 2, base + 12, { size: 12, align: 'center', color: '#334155' });
  });
}
