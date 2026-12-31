/**
 * Cursor swarm: when the AI Teacher adds elements to the board, a swarm of arrow cursors
 * "draws" each element, so it looks like the agent builds the board in real time.
 *
 * The planner and painter come from an open-source project, vendored under ./vendor/cursor-swarm-build
 * (MIT, by Hadbi Mohamed, see that folder's LICENSE and NOTICE.md). ./controller.ts adapts them to the
 * board: board coordinates, pan and zoom, and the reveal of each node.
 *
 * API
 *   const { controller, canvasRef, containerRef } = useCursorSwarm(getViewport);
 *   controller.build(items, { durationMs?, colors?, cursors?, speed? })  // items: SwarmItem[], returns a run
 *   controller.skip()                                                   // finish now, clear masks and cursors
 *   controller.busy                                                     // true while a batch is playing
 *
 *   SwarmItem = { id, kind: 'text' | 'card' | 'connector' | 'image', rect: {x,y,w,h}, path?, rtl?, chars? }
 *   Coordinates are board coordinates (React Flow units), so cursors follow pan and zoom.
 *   The canvas is an overlay with pointer-events none. Reduced motion completes at once.
 *
 * Frames run on requestAnimationFrame and write styles and canvas directly; React does not re-render per frame.
 */
import { useEffect, useRef, useState } from 'react';
import { CursorSwarmController, type Viewport } from './controller';

export { CursorSwarmController, nodeBoardRect, kindOf, deviceCursorCap, prefersReducedMotion } from './controller';
export type { Viewport, SwarmBuildOptions, SwarmItem, SwarmRun, SwarmKind, Rect, Point } from './controller';

export function useCursorSwarm(getViewport: () => Viewport) {
  const [controller] = useState(() => new CursorSwarmController());
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const viewportRef = useRef(getViewport);
  viewportRef.current = getViewport;

  useEffect(() => {
    // Read the refs lazily: the board may mount after this effect runs (home and onboarding come first).
    controller.attach(
      () => canvasRef.current,
      () => containerRef.current,
      () => viewportRef.current(),
    );
    return () => controller.dispose();
  }, [controller]);

  return { controller, canvasRef, containerRef };
}
