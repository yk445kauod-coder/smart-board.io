import { describe, expect, it } from 'vitest';
import {
  animationDuration,
  applyCameraSteps,
  MAX_ZOOM,
  MIN_ZOOM,
  USER_PAN_HOLD_MS,
  userIsMoving,
  viewportFor,
} from '../../services/ai/teacherAgent/camera';

const screen = { w: 1440, h: 900 };

describe('camera', () => {
  it('frames a board rectangle inside the visible screen', () => {
    const rect = { x: 0, y: 0, w: 800, h: 450 };
    const vp = viewportFor(rect, screen);
    expect(vp.zoom).toBeGreaterThanOrEqual(MIN_ZOOM);
    expect(vp.zoom).toBeLessThanOrEqual(MAX_ZOOM);
    expect(rect.x * vp.zoom + vp.x).toBeGreaterThanOrEqual(0);
    expect((rect.x + rect.w) * vp.zoom + vp.x).toBeLessThanOrEqual(screen.w);
  });

  it('respects a max zoom for follow frames', () => {
    const vp = viewportFor({ x: 600, y: 300, w: 100, h: 60 }, screen, 1.1);
    expect(vp.zoom).toBeLessThanOrEqual(1.1 + 1e-9);
  });

  it('applies a frame step through the same framing rule', () => {
    const rect = { x: 0, y: 0, w: 400, h: 300 };
    const start = { x: 0, y: 0, zoom: 1 };
    expect(applyCameraSteps(start, [{ kind: 'frame', rect }], screen)).toEqual(viewportFor(rect, screen, MAX_ZOOM));
  });

  it('clamps a zoom step', () => {
    const vp = applyCameraSteps({ x: 0, y: 0, zoom: 1 }, [{ kind: 'zoom', zoom: 5 }], screen);
    expect(vp.zoom).toBeLessThanOrEqual(MAX_ZOOM);
  });

  it('pans in board units scaled by zoom', () => {
    const vp = applyCameraSteps({ x: 0, y: 0, zoom: 2 }, [{ kind: 'pan', dx: 100, dy: 0 }], screen);
    expect(vp.x).toBe(-200);
    expect(vp.y).toBe(0);
  });

  it('holds still for a few seconds after a manual pan', () => {
    expect(userIsMoving(null, 5000)).toBe(false);
    expect(userIsMoving(1000, 1000 + USER_PAN_HOLD_MS - 1)).toBe(true);
    expect(userIsMoving(1000, 1000 + USER_PAN_HOLD_MS + 1)).toBe(false);
  });

  it('has no animation with reduced motion', () => {
    expect(animationDuration(true)).toBe(0);
    expect(animationDuration(false)).toBeGreaterThan(0);
  });
});
