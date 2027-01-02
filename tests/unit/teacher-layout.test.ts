import { describe, expect, it } from 'vitest';
import { collides, resolvePlacement, sanitizeNumber, SLIDE_H, SLIDE_W, type Rect } from '../../services/ai/teacherAgent/layout';

function inside(r: Rect): boolean {
  return r.x >= 0 && r.y >= 0 && r.x + r.w <= SLIDE_W && r.y + r.h <= SLIDE_H;
}

describe('layout placement', () => {
  it('auto-flow places many boxes with no overlap', () => {
    const placed: Rect[] = [];
    for (let i = 0; i < 12; i++) {
      const r = resolvePlacement(placed, { w: 300, h: 200 }, false);
      expect(r).not.toBeNull();
      placed.push(r!);
    }
    for (let i = 0; i < placed.length; i++) {
      for (let j = i + 1; j < placed.length; j++) {
        expect(collides(placed[i], placed[j], 0)).toBe(false);
      }
    }
    placed.forEach((r) => expect(inside(r)).toBe(true));
  });

  it('clamps out-of-range coordinates inside the slide', () => {
    const r = resolvePlacement([], { w: 300, h: 200, x: -500, y: 5000 }, false);
    expect(r).not.toBeNull();
    expect(inside(r!)).toBe(true);
  });

  it('resolves a requested position that collides with an occupied box', () => {
    const occupied: Rect[] = [{ x: 100, y: 100, w: 400, h: 300 }];
    const r = resolvePlacement(occupied, { w: 200, h: 100, x: 120, y: 120 }, false);
    expect(r).not.toBeNull();
    expect(collides(r!, occupied[0], 0)).toBe(false);
    expect(inside(r!)).toBe(true);
  });

  it('puts a right-column request in the right half', () => {
    const r = resolvePlacement([], { w: 400, h: 200, region: 'right' }, false);
    expect(r).not.toBeNull();
    expect(r!.x).toBeGreaterThan(SLIDE_W / 2);
  });

  it('returns null once a page is full instead of spilling off the slide', () => {
    const placed: Rect[] = [];
    let result: Rect | null = null;
    for (let i = 0; i < 50 && !result; i++) {
      const r = resolvePlacement(placed, { w: 800, h: 400 }, false);
      if (r) placed.push(r);
      else result = null;
      if (!r) break;
    }
    expect(placed.length).toBeLessThan(50);
    expect(resolvePlacement(placed, { w: 800, h: 400 }, false)).toBeNull();
  });

  it('sanitizes loose model numbers', () => {
    expect(sanitizeNumber('12', -100, 100)).toBe(12);
    expect(sanitizeNumber('abc', -100, 100)).toBeUndefined();
    expect(sanitizeNumber(Number.NaN, -100, 100)).toBeUndefined();
    expect(sanitizeNumber(Infinity, -100, 100)).toBeUndefined();
    expect(sanitizeNumber(9999, -4000, 4000)).toBe(4000);
  });
});
