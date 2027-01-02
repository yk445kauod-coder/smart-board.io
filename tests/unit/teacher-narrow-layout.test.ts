import { afterEach, describe, expect, it } from 'vitest';
import {
  collides,
  currentRegions,
  forceNarrowBoard,
  isNarrowBoard,
  NARROW_SLIDE_H,
  NARROW_SLIDE_W,
  regionRect,
  resolvePlacement,
  slideSize,
  type Rect,
} from '../../services/ai/teacherAgent/layout';
import { estimateTextHeight, LABEL_MIN, layoutMindMap, type MindMapInput } from '../../services/ai/teacherAgent/diagrams';
import { CINEMA_MAX_ZOOM, CINEMA_MIN_ZOOM, frameRect, WIDE_PAD, wideFrame } from '../../services/ai/teacherAgent/motion/framing';

// Phone column: the page is NARROW_SLIDE_W wide and nothing may leave it.
const COLUMN_W = NARROW_SLIDE_W;
const PHONE = { w: 390, h: 844 };
const PHONE_INSETS = { top: 64, right: 0, bottom: 0, left: 0 };

function inColumn(r: Rect): boolean {
  return r.x >= 0 && r.x + r.w <= COLUMN_W && r.y >= 0 && r.y + r.h <= NARROW_SLIDE_H;
}

afterEach(() => forceNarrowBoard(null));

describe('narrow board switch', () => {
  it('uses the desktop slide when not forced (node has no window)', () => {
    forceNarrowBoard(null);
    expect(isNarrowBoard()).toBe(false);
    expect(slideSize()).toEqual({ w: 1600, h: 900 });
  });

  it('uses the narrow column when forced', () => {
    forceNarrowBoard(true);
    expect(isNarrowBoard()).toBe(true);
    expect(slideSize()).toEqual({ w: NARROW_SLIDE_W, h: NARROW_SLIDE_H });
  });
});

describe('narrow page regions', () => {
  it('every named region is a full-width part of the column', () => {
    forceNarrowBoard(true);
    for (const [name, rect] of Object.entries(currentRegions())) {
      expect(inColumn(rect), name).toBe(true);
      expect(rect.w, name).toBeGreaterThan(300);
    }
    expect(regionRect('right').x).toBe(regionRect('left').x);
    expect(regionRect('bottom-right').y).toBeGreaterThan(regionRect('top-right').y);
  });
});

describe('narrow placement', () => {
  it('stacks pictures top to bottom with no overlap and nothing outside the column', () => {
    forceNarrowBoard(true);
    const placed: Rect[] = [];
    const sizes = [
      { w: 388, h: 220 }, { w: 300, h: 180 }, { w: 388, h: 240 }, { w: 200, h: 160 },
      { w: 388, h: 200 }, { w: 388, h: 260 }, { w: 250, h: 150 }, { w: 388, h: 200 },
    ];
    for (const size of sizes) {
      const r = resolvePlacement(placed, size, true);
      expect(r).not.toBeNull();
      placed.push(r!);
    }
    for (let i = 0; i < placed.length; i++) {
      expect(inColumn(placed[i])).toBe(true);
      for (let j = i + 1; j < placed.length; j++) {
        expect(collides(placed[i], placed[j], 0)).toBe(false);
      }
    }
  });

  it('a side region request still lands inside the column', () => {
    forceNarrowBoard(true);
    const r = resolvePlacement([], { w: 700, h: 300, region: 'right' }, false);
    expect(r).not.toBeNull();
    expect(inColumn(r!)).toBe(true);
  });
});

describe('narrow mind map', () => {
  const input: MindMapInput = {
    center: 'البناء الضوئي وأهم العوامل المؤثرة فيه',
    branches: [
      { label: 'المادة الخام والماء وثاني أكسيد الكربون', children: ['الماء يصل من الجذور', 'ثاني أكسيد الكربون من الهواء'] },
      { label: 'الضوء', children: ['شدة الضوء', 'طول الموجة'] },
      { label: 'الكلوروفيل', children: ['صبغة خضراء داخل البلاستيدات'] },
      { label: 'النواتج' },
      { label: 'الأكسجين الناتج يخرج إلى الهواء', children: ['سكر الجلوكوز', 'الأكسجين', 'طاقة كيميائية مخزنة'] },
      { label: 'دور النبات في البيئة' },
    ],
  };
  const W = COLUMN_W - 2 * 16;
  const H = 640;

  it('keeps every label inside the width, at least the minimum label size, and clear of the others', () => {
    const layout = layoutMindMap(input, W, H, true, true);
    const texts = layout.pieces.filter((p) => p.kind === 'text');
    expect(texts.length).toBeGreaterThan(4);
    const rects = texts.map((p) => {
      if (p.kind !== 'text') throw new Error('not text');
      const th = estimateTextHeight(p.text, p.w, p.fontSize);
      return { x: p.x, y: p.y, w: p.w, h: th, size: p.fontSize };
    });
    for (const r of rects) {
      expect(r.size).toBeGreaterThanOrEqual(LABEL_MIN);
      expect(r.x).toBeGreaterThanOrEqual(0);
      expect(r.x + r.w).toBeLessThanOrEqual(W + 0.5);
      expect(r.y).toBeGreaterThanOrEqual(0);
      expect(r.y + r.h).toBeLessThanOrEqual(H + 0.5);
    }
    for (let i = 0; i < rects.length; i++) {
      for (let j = i + 1; j < rects.length; j++) {
        const a = rects[i];
        const b = rects[j];
        const apart = a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;
        expect(apart, `${i} vs ${j}`).toBe(true);
      }
    }
  });

  it('keeps every box inside the height even with many branches', () => {
    const big: MindMapInput = { center: 'الفكرة', branches: Array.from({ length: 8 }, (_, i) => ({ label: `فرع رقم ${i + 1} بكلمات كثيرة`, children: ['أ', 'ب', 'ج'] })) };
    const layout = layoutMindMap(big, W, H, false, true);
    for (const p of layout.pieces) {
      if (p.kind === 'shape') {
        expect(p.y + p.h).toBeLessThanOrEqual(H);
        expect(p.x + p.w).toBeLessThanOrEqual(W);
      }
    }
  });
});

describe('narrow camera frame', () => {
  it('the overview shot fits the whole column inside the phone width', () => {
    forceNarrowBoard(true);
    const view = wideFrame(PHONE, PHONE_INSETS);
    expect(NARROW_SLIDE_W * view.zoom).toBeLessThanOrEqual(PHONE.w);
  });

  it('a section close-up keeps body text at 16 px or more and inside the width', () => {
    forceNarrowBoard(true);
    const section: Rect = { x: 16, y: 150, w: 388, h: 400 };
    const view = frameRect(section, PHONE, PHONE_INSETS, { min: CINEMA_MIN_ZOOM, max: CINEMA_MAX_ZOOM }, WIDE_PAD);
    expect(24 * view.zoom).toBeGreaterThanOrEqual(16);
    expect(LABEL_MIN * view.zoom).toBeGreaterThanOrEqual(14);
    expect(section.w * view.zoom).toBeLessThanOrEqual(PHONE.w);
  });
});
