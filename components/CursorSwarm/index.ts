/**
 * Cursor swarm: when the AI Teacher adds elements to the board, a swarm of arrow cursors
 * flies in from the edge and "draws" each element, so it looks like the agent builds the
 * board in real time. The board state is committed at once (undo and save are unaffected);
 * the swarm only masks the new node DOM while it plays, then removes the masks.
 *
 * API
 *   const { controller, canvasRef, containerRef } = useCursorSwarm(getViewport);
 *   controller.build(items, { origin?, speed?, seed? })   // items: SwarmItem[], returns a run
 *   controller.skip()                                    // finish now, clear masks and cursors
 *   controller.busy                                      // true while a batch is playing
 *
 *   SwarmItem = { id, kind: 'text' | 'card' | 'connector' | 'image', rect: {x,y,w,h}, path?, color? }
 *   Coordinates are board coordinates (React Flow units), so cursors follow pan and zoom.
 *   The canvas is an overlay with pointer-events none. Reduced motion completes at once.
 *
 * Not a React re-render loop: frames run on requestAnimationFrame and write styles directly.
 * Maths: ./geometry.ts. Scheduler: ./engine.ts. DOM side: ./controller.ts.
 */
import { useEffect, useRef, useState } from 'react';
import { CursorSwarmController, type Viewport } from './controller';

export { CursorSwarmController, nodeBoardRect, kindOf, deviceCursorCap, prefersReducedMotion } from './controller';
export type { Viewport, SwarmBuildOptions } from './controller';
export type { SwarmItem, SwarmOptions, SwarmRun } from './engine';
export type { SwarmKind, Rect, Point } from './geometry';

export function useCursorSwarm(getViewport: () => Viewport) {
  const [controller] = useState(() => new CursorSwarmController());
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const viewportRef = useRef(getViewport);
  viewportRef.current = getViewport;

  useEffect(() => {
    // Read the refs lazily: the board may mount after this effect runs (home and onboarding come first).
    controller.attach(() => canvasRef.current, () => containerRef.current, () => viewportRef.current());
    return () => controller.dispose();
  }, [controller]);

  return { controller, canvasRef, containerRef };
}
