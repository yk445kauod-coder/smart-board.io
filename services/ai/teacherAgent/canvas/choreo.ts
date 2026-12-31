/**
 * Choreography hook. The board reports, for every object it builds, what was built,
 * where (rect), in which colour, and in what order. The cursor swarm and the camera use
 * this to animate the build. When no swarm is mounted, NOOP_SWARM keeps the calls harmless.
 */
import type { Rect } from '../layout';
import type { BuildStep } from './types';

export interface SwarmOptions {
  kind: string;
  color: string;
  durationMs: number;
}

/** What the cursor swarm exposes. `target` is a box, or a path id for a connector. */
export interface SwarmLike {
  build(target: Rect | string, opts: SwarmOptions): void;
}

export const NOOP_SWARM: SwarmLike = { build: () => undefined };

/** Uses the candidate when it really has a build function, otherwise the no-op. */
export function resolveSwarm(candidate: unknown): SwarmLike {
  const c = candidate as Partial<SwarmLike> | null | undefined;
  return c && typeof c.build === 'function' ? (c as SwarmLike) : NOOP_SWARM;
}

export function orderedBuild(steps: readonly BuildStep[]): BuildStep[] {
  return [...steps].sort((a, b) => a.order - b.order);
}

/**
 * Plays the build steps in order. A swarm error never stops the board from being drawn,
 * so each call is guarded. Returns how many steps were sent.
 */
export function playBuild(steps: readonly BuildStep[], swarm: SwarmLike = NOOP_SWARM): number {
  let sent = 0;
  for (const s of orderedBuild(steps)) {
    try {
      swarm.build(s.rect, { kind: s.kind, color: s.color, durationMs: s.durationMs });
      sent++;
    } catch {
      // The swarm is decoration; the board is already correct.
    }
  }
  return sent;
}
