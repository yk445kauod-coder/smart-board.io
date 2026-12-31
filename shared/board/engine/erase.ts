import type { Pt } from '../geometry';

/**
 * Stroke-level eraser. Removes the parts of a stroke that fall within `radius` of any
 * eraser sample and returns the surviving runs. A stroke that is not touched comes back
 * unchanged as a single run. Runs with fewer than two points are dropped.
 */
export function splitStroke(points: Pt[], eraser: Pt[], radius: number): Pt[][] {
  const hit = (p: Pt) => eraser.some((e) => Math.hypot(p.x - e.x, p.y - e.y) <= radius);
  if (!points.some(hit)) return [points];
  const runs: Pt[][] = [];
  let run: Pt[] = [];
  for (const p of points) {
    if (hit(p)) {
      if (run.length >= 2) runs.push(run);
      run = [];
    } else {
      run.push(p);
    }
  }
  if (run.length >= 2) runs.push(run);
  return runs;
}

export function strokeTouched(points: Pt[], eraser: Pt[], radius: number): boolean {
  return points.some((p) => eraser.some((e) => Math.hypot(p.x - e.x, p.y - e.y) <= radius));
}
