import { describe, it, expect } from 'vitest';
import type { Rect } from '../../services/ai/teacherAgent/layout';
import type { Viewport } from '../../services/ai/teacherAgent/camera';
import { insetsFor, wideFrame, frameRect, usableBox } from '../../services/ai/teacherAgent/motion/framing';
import {
  SWARM_ZOOM, SwarmDirector, groupRect, pickFocus, smoothDamp, deadZone, swarmFrame, centreDistance,
} from '../../services/ai/teacherAgent/motion/swarmCamera';
import { drawTransform } from '../../components/CursorSwarm/controller';

const SCREEN = { w: 1440, h: 900 };
const NO_AI = insetsFor(SCREEN, false);
const WITH_AI = insetsFor(SCREEN, true);
const block = (x: number, y: number, w = 300, h = 160): Rect => ({ x, y, w, h });

/** Screen position of a board point under a view. */
const onScreen = (v: Viewport, p: { x: number; y: number }) => ({ x: p.x * v.zoom + v.x, y: p.y * v.zoom + v.y });

describe('swarm camera: target selection', () => {
  it('frames the one block being drawn', () => {
    const b = block(100, 100);
    expect(groupRect([b], SCREEN, NO_AI)).toEqual(b);
  });

  it('frames the union of close blocks that fit one readable shot', () => {
    const g = groupRect([block(100, 100), block(450, 120)], SCREEN, NO_AI);
    expect(g).toEqual({ x: 100, y: 100, w: 650, h: 180 });
  });

  it('keeps the first block when the union would be too large to read', () => {
    const first = block(0, 0);
    const g = groupRect([first, block(5000, 3000)], SCREEN, NO_AI);
    expect(g).toEqual(first);
  });

  it('returns null when nothing is being drawn', () => {
    expect(groupRect([], SCREEN, NO_AI)).toBeNull();
  });

  it('holds the previous focus while it is still being drawn', () => {
    const prev = block(100, 100);
    const picked = pickFocus(prev, [block(900, 500), prev], SCREEN, NO_AI);
    expect(picked).toBe(prev);
  });

  it('switches to the new block once the old one has finished', () => {
    const prev = block(100, 100);
    const next = block(900, 500);
    expect(pickFocus(prev, [next], SCREEN, NO_AI)).toEqual(next);
    expect(pickFocus(prev, [], SCREEN, NO_AI)).toBeNull();
  });

  it('measures distance between block centres', () => {
    expect(centreDistance(block(0, 0, 100, 100), block(300, 0, 100, 100))).toBe(300);
  });

  it('frames the focus at a zoom inside the swarm range', () => {
    const v = swarmFrame(block(200, 200, 260, 140), SCREEN, WITH_AI);
    expect(v.zoom).toBeGreaterThanOrEqual(SWARM_ZOOM.min - 1e-9);
    expect(v.zoom).toBeLessThanOrEqual(SWARM_ZOOM.max + 1e-9);
  });

  it('falls back to the wide shot when there is no focus', () => {
    expect(swarmFrame(null, SCREEN, NO_AI)).toEqual(wideFrame(SCREEN, NO_AI));
  });
});

describe('swarm camera: insets', () => {
  it('centres the focus in the space left by the AI panel', () => {
    const b = block(1000, 400, 300, 160);
    const v = swarmFrame(b, SCREEN, WITH_AI);
    const c = onScreen(v, { x: b.x + b.w / 2, y: b.y + b.h / 2 });
    const box = usableBox(SCREEN, WITH_AI);
    expect(c.x).toBeCloseTo(box.x + box.w / 2, 3);
    expect(c.y).toBeCloseTo(box.y + box.h / 2, 3);
    expect(c.x).toBeLessThan(SCREEN.w - WITH_AI.right);
  });

  it('keeps a block that fits fully inside the box (no crop)', () => {
    const b = block(0, 0, 400, 220);
    const v = frameRect(b, SCREEN, WITH_AI, SWARM_ZOOM);
    const box = usableBox(SCREEN, WITH_AI);
    const tl = onScreen(v, { x: b.x, y: b.y });
    const br = onScreen(v, { x: b.x + b.w, y: b.y + b.h });
    expect(tl.x).toBeGreaterThanOrEqual(box.x - 1e-6);
    expect(tl.y).toBeGreaterThanOrEqual(box.y - 1e-6);
    expect(br.x).toBeLessThanOrEqual(box.x + box.w + 1e-6);
    expect(br.y).toBeLessThanOrEqual(box.y + box.h + 1e-6);
  });
});

describe('swarm camera: smoothing and dead zone', () => {
  it('moves toward the target and settles on it', () => {
    let s = { value: 0, velocity: 0 };
    for (let i = 0; i < 300; i += 1) s = smoothDamp(s.value, s.velocity, 500, 0.4, 1 / 60);
    expect(s.value).toBeCloseTo(500, 6);
  });

  it('never overshoots the target (critically damped)', () => {
    let s = { value: 0, velocity: 0 };
    let max = 0;
    for (let i = 0; i < 600; i += 1) {
      s = smoothDamp(s.value, s.velocity, 100, 0.3, 1 / 60);
      max = Math.max(max, s.value);
    }
    expect(max).toBeLessThanOrEqual(100 + 1e-9);
  });

  it('does nothing when the time step is zero', () => {
    expect(smoothDamp(3, 2, 100, 0.4, 0)).toEqual({ value: 3, velocity: 2 });
  });

  it('dead zone keeps the current value for tiny moves only', () => {
    expect(deadZone(100, 103, 6)).toBe(100);
    expect(deadZone(100, 140, 6)).toBe(140);
  });

  it('director ignores a target change inside the dead zone', () => {
    const start: Viewport = { x: -100, y: -50, zoom: 1.4 };
    const d = new SwarmDirector(start);
    d.setTarget({ x: -101, y: -50, zoom: 1.4 });
    expect(d.settled()).toBe(true);
    expect(d.step(1 / 60)).toEqual(start);
  });

  it('director eases monotonically toward a far target', () => {
    const d = new SwarmDirector({ x: 0, y: 0, zoom: 1 });
    d.setTarget({ x: -800, y: 0, zoom: 1.5 });
    let prevX = 0;
    let frames = 0;
    while (!d.settled() && frames < 1000) {
      const v = d.step(1 / 60);
      expect(v.x).toBeLessThanOrEqual(prevX + 1e-9);
      prevX = v.x;
      frames += 1;
    }
    expect(d.settled()).toBe(true);
    expect(d.current.zoom).toBeCloseTo(1.5, 2);
  });

  it('director sync takes the member view as the new start', () => {
    const d = new SwarmDirector({ x: 0, y: 0, zoom: 1 });
    d.setTarget({ x: -800, y: 0, zoom: 1.5 });
    d.step(1 / 60);
    d.sync({ x: 12, y: 34, zoom: 0.9 });
    expect(d.current).toEqual({ x: 12, y: 34, zoom: 0.9 });
    expect(d.settled()).toBe(true);
  });
});

describe('swarm camera: overlay stays on board coordinates', () => {
  it('a board point lands on the same place on screen after a camera move', () => {
    // The swarm canvas paints through drawTransform(built, now): a board point drawn at build time
    // must stay on the same screen spot as the camera moves to the current view.
    const built: Viewport = { x: 0, y: 0, zoom: 1 };
    const now: Viewport = { x: -300, y: -120, zoom: 1.6 };
    const t = drawTransform(built, now);
    const p = { x: 500, y: 240 };
    const drawn = { x: p.x * t.scale + t.tx, y: p.y * t.scale + t.ty };
    const actual = onScreen(now, p);
    expect(drawn.x).toBeCloseTo(actual.x, 6);
    expect(drawn.y).toBeCloseTo(actual.y, 6);
  });

  it('is the identity when the view has not moved', () => {
    const v: Viewport = { x: 40, y: 10, zoom: 1.2 };
    const t = drawTransform(v, v);
    expect(t.scale).toBeCloseTo(1, 9);
    expect(t.tx).toBeCloseTo(0, 9);
    expect(t.ty).toBeCloseTo(0, 9);
  });
});
