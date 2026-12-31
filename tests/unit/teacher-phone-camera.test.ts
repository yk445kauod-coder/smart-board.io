import { afterEach, describe, expect, it } from 'vitest';
import { forceNarrowBoard, NARROW_SLIDE_H, NARROW_SLIDE_W } from '../../services/ai/teacherAgent/layout';
import { currentSlideFrame, viewportFor, type ScreenSize } from '../../services/ai/teacherAgent/camera';
import { PHONE_BODY_MIN_PX, PHONE_BODY_WORLD_PX, PHONE_CLOSE_MIN_ZOOM, phoneWindows, wideFrame } from '../../services/ai/teacherAgent/motion/framing';
import { planSectionTour } from '../../services/ai/teacherAgent/motion/shots';

// A 390 x 844 phone under the toolbar (64 px top inset), with no bottom sheet.
const PHONE: ScreenSize = { w: 390, h: 844, insets: { top: 64, right: 0, bottom: 0, left: 0 } };
const INSETS = { top: 64, right: 0, bottom: 0, left: 0 };

afterEach(() => forceNarrowBoard(null));

describe('phone camera: the page fits the width, the tour goes down', () => {
  it('wide shot fits the 420-unit column to the phone width, not the 1800-unit height', () => {
    forceNarrowBoard(true);
    const wide = wideFrame(PHONE, INSETS);
    // (390 - 2 * 8) / 388 = 0.96 (the 388-unit column is the page inside its 16-unit margins): body text at 18 world units reads at about 17 px.
    expect(wide.zoom).toBeGreaterThan(0.85);
    expect(wide.zoom).toBeLessThan(0.99);
    expect(PHONE_BODY_WORLD_PX * wide.zoom).toBeGreaterThanOrEqual(PHONE_BODY_MIN_PX);
    // The top of the page sits just under the toolbar.
    expect(Math.abs(wide.y + 16 * wide.zoom - (64 + 8))).toBeLessThan(1);
    // The whole width is on screen.
    expect(wide.x + 16 * wide.zoom).toBeGreaterThanOrEqual(0);
    expect(wide.x + (NARROW_SLIDE_W - 16) * wide.zoom).toBeLessThanOrEqual(390);
  });

  it('whole-page view on a phone is width-fit and starts at the top', () => {
    forceNarrowBoard(true);
    const v = viewportFor(currentSlideFrame(), PHONE);
    expect(v.zoom).toBeGreaterThan(0.85);
    expect(PHONE_BODY_WORLD_PX * v.zoom).toBeGreaterThanOrEqual(PHONE_BODY_MIN_PX);
  });

  it('a full-width section is a close shot at the body-text floor', () => {
    forceNarrowBoard(true);
    const section = { x: 16, y: 16, w: 388, h: 500 };
    const shots = planSectionTour({ sections: [section], start: wideFrame(PHONE, INSETS), screen: PHONE, insets: INSETS, reduced: false, narrow: true });
    const pushes = shots.filter((s) => s.kind === 'push');
    expect(pushes.length).toBe(1);
    expect(pushes[0].view.zoom).toBeGreaterThanOrEqual(PHONE_CLOSE_MIN_ZOOM - 1e-9);
    expect(PHONE_BODY_WORLD_PX * pushes[0].view.zoom).toBeGreaterThanOrEqual(PHONE_BODY_MIN_PX);
  });

  it('a section taller than the screen is split into windows that each stay readable and whole', () => {
    forceNarrowBoard(true);
    const tall = { x: 16, y: 100, w: 388, h: 1500 };
    const parts = phoneWindows(tall, PHONE, INSETS);
    expect(parts.length).toBeGreaterThan(1);
    // The windows cover the section exactly, without gaps.
    expect(parts[0].y).toBe(100);
    expect(parts[parts.length - 1].y + parts[parts.length - 1].h).toBeCloseTo(1600, 6);
    const shots = planSectionTour({ sections: [tall], start: wideFrame(PHONE, INSETS), screen: PHONE, insets: INSETS, reduced: false, narrow: true });
    const pushes = shots.filter((s) => s.kind === 'push');
    expect(pushes.length).toBe(parts.length);
    for (const s of pushes) {
      expect(PHONE_BODY_WORLD_PX * s.view.zoom).toBeGreaterThanOrEqual(PHONE_BODY_MIN_PX);
    }
  });

  it('desktop blocks are not split and the wide shot keeps the slide fit', () => {
    forceNarrowBoard(false);
    const tall = { x: 16, y: 16, w: 1568, h: 1768 };
    expect(phoneWindows(tall, { w: 1440, h: 900, insets: INSETS }, INSETS)).toEqual([tall]);
    expect(currentSlideFrame().w).toBeGreaterThan(NARROW_SLIDE_W);
  });
});
