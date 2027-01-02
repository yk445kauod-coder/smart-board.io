import { afterEach, describe, expect, it } from 'vitest';
import { forceNarrowBoard, isNarrowBoard, NARROW_SLIDE_H, NARROW_SLIDE_MARGIN, NARROW_SLIDE_W, slideMargin, slideSize } from '../../services/ai/teacherAgent/layout';
import { fitContentFrame, phoneWidthFrame, type Insets } from '../../services/ai/teacherAgent/motion/framing';
import type { ScreenSize } from '../../services/ai/teacherAgent/camera';

// A 390 x 844 phone: toolbar on top (64 px), AI bottom sheet peeking (about 20% of the height).
const PHONE: ScreenSize = { w: 390, h: 844 };
const SHEET: Insets = { top: 64, right: 0, bottom: 169, left: 0 };
const PAD = 8;

afterEach(() => forceNarrowBoard(null));

describe('narrow board decision and column', () => {
  it('is narrow only when forced on, and the desktop board keeps its size when it is not', () => {
    expect(isNarrowBoard()).toBe(false);
    expect(slideSize()).toEqual({ w: 1600, h: 900 });
    forceNarrowBoard(true);
    expect(isNarrowBoard()).toBe(true);
    expect(slideSize()).toEqual({ w: NARROW_SLIDE_W, h: NARROW_SLIDE_H });
    expect(slideMargin()).toBe(NARROW_SLIDE_MARGIN);
    forceNarrowBoard(false);
    expect(slideSize()).toEqual({ w: 1600, h: 900 });
  });

  it('the column a picture or a scene can use on a phone is at most 420 units wide', () => {
    forceNarrowBoard(true);
    const column = slideSize().w - 2 * slideMargin();
    expect(column).toBeGreaterThan(0);
    expect(column).toBeLessThanOrEqual(420);
  });
});

describe('built lesson camera on the phone: fit the width, never the height', () => {
  it('a tall lesson is fitted to the screen width even when the bottom sheet covers the height', () => {
    forceNarrowBoard(true);
    // The whole page (420 wide) fits the screen width: (390 - 2 * pad) / 420. A height fit under the sheet would be smaller.
    const page = { x: 16, y: 16, w: 388, h: 1200 };
    const v = fitContentFrame([page], PHONE, SHEET);
    expect(v).not.toBeNull();
    const z = (390 - 2 * PAD) / 420;
    expect(v!.zoom).toBeCloseTo(z, 3);
    expect(v!.zoom).toBeGreaterThan(0.88);
    // The top of the lesson sits just under the toolbar, and the column is centred on the screen.
    expect(v!.y + 16 * v!.zoom).toBeCloseTo(64 + PAD, 1);
    expect(v!.x + 210 * v!.zoom).toBeCloseTo(195, 1);
  });

  it('phoneWidthFrame keeps the whole width of the block on screen', () => {
    forceNarrowBoard(true);
    const v = phoneWidthFrame({ x: 16, y: 16, w: 388, h: 900 }, PHONE, SHEET);
    expect(v.x + 16 * v.zoom).toBeGreaterThanOrEqual(0);
    expect(v.x + 404 * v.zoom).toBeLessThanOrEqual(390);
  });

  it('the desktop fit is unchanged by the phone rule', () => {
    forceNarrowBoard(false);
    const v = fitContentFrame([{ x: 40, y: 40, w: 1520, h: 820 }], { w: 1440, h: 900 }, { top: 64, right: 0, bottom: 0, left: 0 });
    expect(v).not.toBeNull();
    expect(v!.zoom).toBeLessThan(1);
    expect(v!.zoom).toBeGreaterThan(0.35);
  });
});
