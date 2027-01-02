import { describe, expect, it } from 'vitest';
import { outlineGroups, signedArea, textOutlines, traceMask } from '../../services/ai/teacherAgent/r3dfr/glyphs';
import { r3dfrKey } from '../../services/ai/teacherAgent/r3dfr/cache';
import { normaliseMaterial, normaliseText, specForElement } from '../../services/ai/teacherAgent/r3dfr';
import { rectOutline } from '../../services/ai/teacherAgent/r3dfr/mesh';

/** A w x h mask with filled rectangles [x0, x1) x [y0, y1). */
function mask(w: number, h: number, rects: [number, number, number, number][]): Uint8Array {
  const m = new Uint8Array(w * h);
  for (const [x0, y0, x1, y1] of rects) {
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) m[y * w + x] = 1;
  }
  return m;
}

describe('r3Dfr glyph tracing', () => {
  it('traces one filled square into one closed loop of four corners', () => {
    const loops = traceMask(mask(6, 6, [[1, 1, 4, 4]]), 6, 6);
    expect(loops.length).toBe(1);
    const groups = outlineGroups(loops);
    expect(groups.length).toBe(1);
    expect(groups[0]!.outer.length).toBe(4);
    expect(Math.abs(signedArea(groups[0]!.outer))).toBeCloseTo(9, 9);
    expect(groups[0]!.holes.length).toBe(0);
  });

  it('keeps a hole inside its outer outline, like the counter of an o', () => {
    const m = mask(9, 9, [[1, 1, 8, 8]]);
    for (let y = 3; y < 6; y++) for (let x = 3; x < 6; x++) m[y * 9 + x] = 0;
    const groups = outlineGroups(traceMask(m, 9, 9));
    expect(groups.length).toBe(1);
    expect(groups[0]!.holes.length).toBe(1);
    expect(Math.abs(signedArea(groups[0]!.outer))).toBeCloseTo(49, 9);
    // Simplification may shave a corner of a 3x3 hole (about 1 px at this size), so allow for it.
    const hole = Math.abs(signedArea(groups[0]!.holes[0]!));
    expect(hole).toBeGreaterThan(6);
    expect(hole).toBeLessThanOrEqual(9);
  });

  it('keeps separate shapes as separate outlines', () => {
    const groups = outlineGroups(traceMask(mask(12, 6, [[0, 0, 3, 3], [6, 0, 10, 4]]), 12, 6));
    expect(groups.length).toBe(2);
    expect(groups.every((g) => g.holes.length === 0)).toBe(true);
  });

  it('drops empty masks and blank text without touching a canvas', () => {
    expect(traceMask(new Uint8Array(0), 0, 0)).toEqual([]);
    const noCanvas = () => ({ width: 0, height: 0, getContext: () => null });
    expect(textOutlines('   ', noCanvas)).toBeNull();
    expect(textOutlines('abc', noCanvas)).toBeNull();
  });
});

describe('r3Dfr text and the new materials', () => {
  it('reads chrome, marble and neon, including Arabic words', () => {
    expect(normaliseMaterial('chrome')).toBe('chrome');
    expect(normaliseMaterial('رخام')).toBe('marble');
    expect(normaliseMaterial('neon')).toBe('neon');
    expect(normaliseMaterial('chrom')).toBe('chrome');
  });

  it('trims text to one line of at most 200 characters', () => {
    expect(normaliseText('  hello\n  world ')).toBe('hello world');
    expect(normaliseText(42)).toBe('');
    expect(normaliseText('x'.repeat(500)).length).toBe(200);
  });

  it('adds text to the spec only when there is some, and changes the cache key', () => {
    const plain = specForElement({ width: 200, height: 80, color: '#112233' });
    expect('text' in plain).toBe(false);
    const titled = specForElement({ width: 200, height: 80, color: '#112233', text: 'Hi' });
    expect(titled.text).toBe('Hi');
    expect(r3dfrKey(titled, 'low')).not.toBe(r3dfrKey(plain, 'low'));
  });

  it('keeps the outline helper usable for glyph boxes', () => {
    expect(rectOutline(10, 5, 1).length).toBeGreaterThan(4);
  });
});
