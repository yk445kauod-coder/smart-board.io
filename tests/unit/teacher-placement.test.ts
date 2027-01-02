import { describe, expect, it } from 'vitest';
import { alignedTo, editDistance, normalizeName, resolveAt, resolveId, type PlaceTarget } from '../../services/ai/teacherAgent/placement';
import { collides, PLACE_GAP, SLIDE_H, SLIDE_MARGIN, SLIDE_W, type Rect } from '../../services/ai/teacherAgent/layout';

const targets: PlaceTarget[] = [
  { id: 'title', label: 'Water cycle', rect: { x: 40, y: 40, w: 1520, h: 100 } },
  { id: 'diagram', label: 'الدورة', rect: { x: 200, y: 200, w: 600, h: 400 } },
  { id: 'side', label: 'Notes', rect: { x: 900, y: 200, w: 400, h: 200 } },
];

const noOverlap = (rect: Rect | null, occupied: Rect[]): boolean => {
  if (!rect) return false;
  return !occupied.some((o) => collides(rect, o, 0));
};

describe('near-miss ids', () => {
  it('finds exact, normalised, label and close matches', () => {
    expect(resolveId('title', targets)).toEqual({ id: 'title', how: 'exact' });
    expect(resolveId(' TITLE ', targets)?.id).toBe('title');
    expect(resolveId('Water cycle', targets)).toEqual({ id: 'title', how: 'label' });
    expect(resolveId('titel', targets)?.id).toBe('title');
    expect(resolveId('diagrams', targets)?.id).toBe('diagram');
  });

  it('matches Arabic labels across letter forms', () => {
    expect(resolveId('الدوره', targets)?.id).toBe('diagram');
    expect(normalizeName('إِلى')).toBe(normalizeName('الى'));
  });

  it('returns null for an unknown name that is far from everything', () => {
    expect(resolveId('zzzzzzzzzz', targets)).toBeNull();
    expect(resolveId('', targets)).toBeNull();
  });

  it('computes edit distance', () => {
    expect(editDistance('kitten', 'sitting')).toBe(3);
    expect(editDistance('', 'abc')).toBe(3);
  });
});

describe('relative addressing', () => {
  const occupied = targets.map((t) => t.rect);

  it('puts a box right of a target with the gap, or left of it on Arabic pages', () => {
    const ltr = resolveAt({ right_of: 'side' }, { targets, occupied, size: { w: 200, h: 100 }, rtl: false });
    expect(ltr.rect?.x).toBe(900 + 400 + PLACE_GAP);
    expect(ltr.rect?.y).toBe(200);
    expect(ltr.why).toContain('right_of side');
    // Isolated from the diagram so the spot to the left of the side note is really free.
    const rtl = resolveAt({ right_of: 'side' }, { targets: [targets[2]], occupied: [targets[2].rect], size: { w: 200, h: 100 }, rtl: true });
    expect(rtl.rect?.x).toBe(900 - 200 - PLACE_GAP);
    // When the spot is taken, the box moves instead of landing on the diagram.
    const blocked = resolveAt({ right_of: 'side' }, { targets, occupied, size: { w: 200, h: 100 }, rtl: true });
    expect(noOverlap(blocked.rect, occupied)).toBe(true);
  });

  it('puts a box below a target', () => {
    const r = resolveAt({ below: 'diagram' }, { targets, occupied, size: { w: 300, h: 120 }, rtl: false });
    expect(r.rect).toEqual({ x: 200, y: 200 + 400 + PLACE_GAP, w: 300, h: 120 });
  });

  it('centres a box inside a target', () => {
    const r = resolveAt({ inside: 'side' }, { targets, occupied: [], size: { w: 100, h: 50 }, rtl: false });
    expect(r.rect).toEqual({ x: 1100 - 50, y: 300 - 25, w: 100, h: 50 });
  });

  it('places a box between two targets that sit side by side', () => {
    const left: PlaceTarget = { id: 'a', rect: { x: 40, y: 300, w: 200, h: 100 } };
    const right: PlaceTarget = { id: 'b', rect: { x: 1000, y: 300, w: 200, h: 100 } };
    const list = [left, right];
    const r = resolveAt({ between: ['a', 'b'] }, { targets: list, occupied: [left.rect, right.rect], size: { w: 200, h: 100 }, rtl: false });
    expect(r.rect?.x).toBeGreaterThan(240);
    expect(r.rect!.x + r.rect!.w).toBeLessThan(1000);
    expect(noOverlap(r.rect, [left.rect, right.rect])).toBe(true);
  });

  it('places a box in a grid cell and keeps it inside the slide', () => {
    const r = resolveAt({ grid: { cols: 3, rows: 2, row: 1, col: 2 } }, { targets: [], occupied: [], size: { w: 200, h: 100 }, rtl: false });
    expect(r.rect).not.toBeNull();
    expect(r.rect!.x).toBeGreaterThanOrEqual(SLIDE_MARGIN);
    expect(r.rect!.x + r.rect!.w).toBeLessThanOrEqual(SLIDE_W - SLIDE_MARGIN);
    expect(r.rect!.y + r.rect!.h).toBeLessThanOrEqual(SLIDE_H - SLIDE_MARGIN);
    expect(r.why).toBe('grid cell 2,3');
  });

  it('mirrors the grid column order on Arabic pages', () => {
    const ltr = resolveAt({ grid: { cols: 3, row: 0, col: 0 } }, { targets: [], occupied: [], size: { w: 100, h: 50 }, rtl: false });
    const rtl = resolveAt({ grid: { cols: 3, row: 0, col: 0 } }, { targets: [], occupied: [], size: { w: 100, h: 50 }, rtl: true });
    expect(ltr.rect!.x).toBeLessThan(rtl.rect!.x);
  });

  it('moves a box off an occupied spot instead of placing it on top', () => {
    const r = resolveAt({ inside: 'diagram' }, { targets, occupied, size: { w: 300, h: 200 }, rtl: false });
    expect(r.rect).not.toBeNull();
    expect(noOverlap(r.rect, occupied)).toBe(true);
  });

  it('falls back to free space when the reference is unknown', () => {
    const r = resolveAt({ right_of: 'nonexistent-thing-xyz' }, { targets, occupied, size: { w: 200, h: 100 }, rtl: false });
    expect(r.rect).not.toBeNull();
    expect(r.why).toContain('not found');
    expect(noOverlap(r.rect, occupied)).toBe(true);
  });

  it('resolves a slide anchor and a region anchor', () => {
    const top = resolveAt({ anchor: 'slide.top' }, { targets: [], occupied: [], size: { w: 200, h: 60 }, rtl: false });
    expect(top.rect!.y).toBeLessThan(SLIDE_H / 2);
    const region = resolveAt({ anchor: 'region.center' }, { targets: [], occupied: [], size: { w: 200, h: 60 }, rtl: false });
    expect(region.rect!.x + region.rect!.w / 2).toBeCloseTo(SLIDE_W / 2, 0);
    const bad = resolveAt({ anchor: 'nowhere' }, { targets: [], occupied: [], size: { w: 200, h: 60 }, rtl: false });
    expect(bad.why).toContain('not known');
  });

  it('keeps the box inside the slide when the wanted spot is off the edge', () => {
    const r = resolveAt({ right_of: 'side' }, { targets: [{ id: 'edge', rect: { x: 1500, y: 0, w: 100, h: 100 } }], occupied: [{ x: 1500, y: 0, w: 100, h: 100 }], size: { w: 400, h: 100 }, rtl: false });
    expect(r.rect).not.toBeNull();
    expect(r.rect!.x + r.rect!.w).toBeLessThanOrEqual(SLIDE_W - SLIDE_MARGIN);
  });

  it('aligns a box to a target edge', () => {
    const mine = { x: 0, y: 500, w: 200, h: 80 };
    const target = targets[2].rect;
    expect(alignedTo(target, mine, 'left')).toEqual({ x: 900, y: 500 });
    expect(alignedTo(target, mine, 'right')).toEqual({ x: 900 + 400 - 200, y: 500 });
    expect(alignedTo(target, mine, 'top')).toEqual({ x: 0, y: 200 });
  });
});
