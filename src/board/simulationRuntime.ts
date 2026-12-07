import matterSource from 'matter-js/build/matter.min.js?raw';
import p5Source from 'p5/lib/p5.min.js?raw';

/**
 * p5.js (LGPL-2.1) and Matter.js (MIT) are bundled and injected into the
 * sandboxed iframe. The iframe still has no network access; this only gives
 * generated simulations a trusted, offline drawing and physics runtime.
 */
export const SIMULATION_LIBRARIES = {
  p5: p5Source,
  matter: matterSource,
} as const;
