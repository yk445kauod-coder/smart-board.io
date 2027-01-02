import { describe, it, expect } from 'vitest';
import { insetsFor, wideFrame, usableBox, SLIDE_FRAME, PHONE_CLOSE_MIN_ZOOM, PHONE_FRAME_PAD, CINEMA_MIN_ZOOM } from '../../services/ai/teacherAgent/motion/framing';
import { planSectionTour, sectionsOfPage, tourDuration, SECTION_HOLD_MS, SECTION_MOVE_MS } from '../../services/ai/teacherAgent/motion/shots';
import type { Rect } from '../../services/ai/teacherAgent/layout';
import type { Viewport } from '../../services/ai/teacherAgent/camera';

const DESK = { w: 1440, h: 900 };
const PHONE = { w: 390, h: 844 };
const start: Viewport = { x: 0, y: 0, zoom: 0.8 };

/** A view shows a rect whole when its screen image stays inside the usable box. */
function screenBox(rect: Rect, v: Viewport): Rect {
  return { x: rect.x * v.zoom + v.x, y: rect.y * v.zoom + v.y, w: rect.w * v.zoom, h: rect.h * v.zoom };
}
function insideBox(r: Rect, box: Rect): boolean {
  const eps = 0.5;
  return r.x >= box.x - eps && r.y >= box.y - eps && r.x + r.w <= box.x + box.w + eps && r.y + r.h <= box.y + box.h + eps;
}

const SECTIONS: Rect[] = [
  { x: 100, y: 120, w: 520, h: 340 },
  { x: 760, y: 120, w: 480, h: 300 },
  { x: 120, y: 560, w: 360, h: 260 },
];

describe('section tour', () => {
  it('visits each section in order, 1.5 to 2 seconds each, then a wide shot', () => {
    const insets = insetsFor(DESK, false);
    const shots = planSectionTour({ sections: SECTIONS, start, screen: DESK, insets, reduced: false, narrow: false });
    expect(shots).toHaveLength(SECTIONS.length + 1);
    SECTIONS.forEach((rect, i) => {
      const s = shots[i];
      expect(s.moveMs).toBe(SECTION_MOVE_MS);
      expect(s.holdMs).toBe(SECTION_HOLD_MS);
      const total = s.moveMs + s.holdMs;
      expect(total).toBeGreaterThanOrEqual(1500);
      expect(total).toBeLessThanOrEqual(2000);
      expect(s.focus).toEqual({ x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 });
    });
    const last = shots[shots.length - 1];
    expect(last.view).toEqual(wideFrame(DESK, insets));
    expect(tourDuration(shots)).toBeGreaterThan(SECTIONS.length * 1500);
  });

  it('never crops a section, on desktop or on a phone', () => {
    for (const [screen, narrow] of [[DESK, false], [PHONE, true]] as const) {
      const insets = insetsFor(screen, narrow, 64, narrow ? 'bottom' : 'right');
      // The phone camera frames with the thin phone padding (8 px), so the box to check is that one.
      const box = usableBox(screen, insets, narrow ? PHONE_FRAME_PAD : undefined);
      const shots = planSectionTour({ sections: SECTIONS, start, screen, insets, reduced: false, narrow });
      SECTIONS.forEach((rect, i) => {
        expect(insideBox(screenBox(rect, shots[i].view), box)).toBe(true);
      });
    }
  });

  it('keeps phone close shots at or above the body text floor when the section fits', () => {
    const insets = insetsFor(PHONE, true, 64, 'bottom');
    const small: Rect[] = [{ x: 200, y: 200, w: 300, h: 200 }];
    const [shot] = planSectionTour({ sections: small, start, screen: PHONE, insets, reduced: false, narrow: true });
    expect(shot.view.zoom).toBeGreaterThanOrEqual(PHONE_CLOSE_MIN_ZOOM - 1e-9);
    expect(shot.view.zoom * 24).toBeGreaterThanOrEqual(16);
  });

  it('desktop close shots keep the cinematic minimum when the section is small enough', () => {
    const insets = insetsFor(DESK, false);
    const small: Rect[] = [{ x: 200, y: 200, w: 300, h: 200 }];
    const [shot] = planSectionTour({ sections: small, start, screen: DESK, insets, reduced: false, narrow: false });
    expect(shot.view.zoom).toBeGreaterThanOrEqual(CINEMA_MIN_ZOOM);
  });

  it('reduced motion gets the wide shot at once, with no moves', () => {
    const insets = insetsFor(DESK, false);
    const shots = planSectionTour({ sections: SECTIONS, start, screen: DESK, insets, reduced: true, narrow: false });
    expect(shots).toHaveLength(1);
    expect(shots[0].moveMs).toBe(0);
    expect(shots[0].holdMs).toBe(0);
    expect(shots[0].view).toEqual(wideFrame(DESK, insets));
  });

  it('returns no tour when there is nothing to show', () => {
    const insets = insetsFor(DESK, false);
    expect(planSectionTour({ sections: [], start, screen: DESK, insets, reduced: false, narrow: false })).toEqual([]);
  });

  it('wide shot shows the whole slide inside the usable box', () => {
    const insets = insetsFor(DESK, false);
    const v = wideFrame(DESK, insets);
    expect(insideBox(screenBox(SLIDE_FRAME, v), usableBox(DESK, insets, 12))).toBe(true);
  });

  it('groups touching boxes into sections and orders them in reading order', () => {
    const boxes: Rect[] = [
      { x: 100, y: 100, w: 200, h: 100 },
      { x: 320, y: 110, w: 100, h: 80 },
      { x: 900, y: 100, w: 200, h: 100 },
      { x: 100, y: 600, w: 300, h: 100 },
      { x: 0, y: 0, w: 0, h: 0 },
    ];
    const rtl = sectionsOfPage(boxes, true);
    expect(rtl).toHaveLength(3);
    expect(rtl[0].x).toBe(900);
    expect(rtl[1].x).toBe(100);
    expect(rtl[1].w).toBe(320);
    expect(rtl[2].y).toBe(600);
    const ltr = sectionsOfPage(boxes, false);
    expect(ltr[0].x).toBe(100);
    expect(ltr[1].x).toBe(900);
  });
});
