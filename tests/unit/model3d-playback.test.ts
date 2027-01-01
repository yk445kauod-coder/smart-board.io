import { describe, expect, it } from 'vitest';
import {
  YawInertia,
  advanceFrame,
  frameIndexForYaw,
  pickPart,
  radiansPerPixel,
  scrubFrame,
  shouldAnimate,
  wrapAngle,
} from '../../services/ai/teacherAgent/model3d/playback';

describe('playback math', () => {
  it('wraps angles into one turn', () => {
    expect(wrapAngle(0)).toBeCloseTo(0);
    expect(wrapAngle(Math.PI * 2 + 0.5)).toBeCloseTo(0.5);
    expect(wrapAngle(-0.5)).toBeGreaterThanOrEqual(0);
  });

  it('maps yaw to a frame index that loops', () => {
    expect(frameIndexForYaw(0, 36)).toBe(0);
    expect(frameIndexForYaw(Math.PI * 2, 36)).toBe(0);
    const quarter = frameIndexForYaw(Math.PI / 2, 36);
    expect(quarter).toBeGreaterThanOrEqual(8);
    expect(quarter).toBeLessThanOrEqual(10);
  });

  it('scales drag by width', () => {
    expect(radiansPerPixel(600)).toBeGreaterThan(0);
    expect(radiansPerPixel(300)).toBeGreaterThan(radiansPerPixel(600));
  });

  it('scrubs a clip by pixels and stays inside the frame range', () => {
    expect(scrubFrame(0, 60, 6, 36)).toBe(10);
    expect(scrubFrame(0, -6, 6, 36)).toBe(35);
    expect(scrubFrame(35, 6, 6, 36)).toBe(0);
  });

  it('advances frames with skipping on a slow device', () => {
    const a = advanceFrame(0, 36, 100, 24);
    expect(a.steps).toBeGreaterThanOrEqual(2);
    expect(a.index).toBe(a.steps % 36);
    const b = advanceFrame(35, 36, 16, 24);
    expect(b.index).toBe(0);
  });

  it('coasts after a fling and then stops', () => {
    const inertia = new YawInertia();
    inertia.grab();
    inertia.drag(20, 0, 0.01);
    inertia.drag(20, 16, 0.01);
    const kick = inertia.yaw;
    inertia.release(32, 0.01);
    for (let i = 0; i < 400; i++) inertia.step(16);
    expect(inertia.yaw).toBeGreaterThan(kick);
    expect(Math.abs(inertia.velocity)).toBeLessThan(1e-4);
  });

  it('does not coast when released without movement', () => {
    const inertia = new YawInertia();
    inertia.grab();
    inertia.release(10, 0.01);
    const before = inertia.yaw;
    inertia.step(16);
    expect(inertia.yaw).toBeCloseTo(before, 6);
  });

  it('animates only when visible, in a live tab, without reduced motion or pause', () => {
    const ok = { visible: true, documentHidden: false, reducedMotion: false, userPaused: false };
    expect(shouldAnimate(ok)).toBe(true);
    expect(shouldAnimate({ ...ok, visible: false })).toBe(false);
    expect(shouldAnimate({ ...ok, documentHidden: true })).toBe(false);
    expect(shouldAnimate({ ...ok, reducedMotion: true })).toBe(false);
    expect(shouldAnimate({ ...ok, userPaused: true })).toBe(false);
  });

  it('picks the smallest part box under the point', () => {
    const boxes = {
      body: [0, 0, 100, 100] as [number, number, number, number],
      eye: [40, 40, 50, 50] as [number, number, number, number],
    };
    expect(pickPart(boxes, 45, 45)).toBe('eye');
    expect(pickPart(boxes, 10, 10)).toBe('body');
    expect(pickPart(boxes, 200, 200)).toBeNull();
  });
});
