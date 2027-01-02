/**
 * Classic fourth-order Runge-Kutta for small systems of ordinary differential equations.
 * Pure and allocation-light: every simulation here has 2 to 8 state variables.
 */

export type Derivative = (t: number, y: readonly number[]) => number[];

export function rk4Step(
  t: number,
  y: readonly number[],
  dt: number,
  f: Derivative,
): number[] {
  const n = y.length;
  const k1 = f(t, y);
  const y2 = new Array<number>(n);
  for (let i = 0; i < n; i++) y2[i] = (y[i] ?? 0) + (dt / 2) * (k1[i] ?? 0);
  const k2 = f(t + dt / 2, y2);
  const y3 = new Array<number>(n);
  for (let i = 0; i < n; i++) y3[i] = (y[i] ?? 0) + (dt / 2) * (k2[i] ?? 0);
  const k3 = f(t + dt / 2, y3);
  const y4 = new Array<number>(n);
  for (let i = 0; i < n; i++) y4[i] = (y[i] ?? 0) + dt * (k3[i] ?? 0);
  const k4 = f(t + dt, y4);
  const out = new Array<number>(n);
  for (let i = 0; i < n; i++) {
    out[i] = (y[i] ?? 0) + (dt / 6) * ((k1[i] ?? 0) + 2 * (k2[i] ?? 0) + 2 * (k3[i] ?? 0) + (k4[i] ?? 0));
  }
  return out;
}

/** Integrate from t0 to t1 in equal steps no larger than `maxDt`. Returns the final state. */
export function integrate(
  t0: number,
  y0: readonly number[],
  t1: number,
  maxDt: number,
  f: Derivative,
): number[] {
  const span = t1 - t0;
  if (!(span > 0)) return [...y0];
  const n = Math.max(1, Math.ceil(span / maxDt));
  const h = span / n;
  let y = [...y0];
  let t = t0;
  for (let i = 0; i < n; i++) {
    y = rk4Step(t, y, h, f);
    t += h;
  }
  return y;
}
