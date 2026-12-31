import rough from 'roughjs';
import type { Pt } from '../geometry';

export type FillPattern = 'solid' | 'hachure' | 'zigzag' | 'cross-hatch' | 'dots';

export interface SketchPath {
  d: string;
  stroke: string;
  strokeWidth: number;
  fill: string;
}

const generator = rough.generator();

/** Stable seed from an element id, so a sketch looks the same on every redraw. */
export function seedFromId(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i += 1) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 2147483646) + 1;
}

/** Hand-drawn outline and fill for a closed polygon, as SVG path data for Konva. */
export function sketchOutline(
  points: Pt[],
  opts: { color: string; strokeWidth: number; fill?: string; pattern?: FillPattern; seed: number },
): SketchPath[] {
  if (points.length < 3) return [];
  const fill = opts.fill && opts.fill !== 'transparent' ? opts.fill : undefined;
  const drawable = generator.polygon(
    points.map((p) => [p.x, p.y] as [number, number]),
    {
      seed: opts.seed,
      roughness: 1.2,
      bowing: 1,
      stroke: opts.color,
      strokeWidth: opts.strokeWidth,
      fill,
      fillStyle: opts.pattern ?? 'solid',
      hachureGap: 10,
      fillWeight: 1.5,
    },
  );
  return generator.toPaths(drawable).map((p) => ({
    d: p.d,
    stroke: p.stroke,
    strokeWidth: p.strokeWidth,
    fill: p.fill ?? 'none',
  }));
}
