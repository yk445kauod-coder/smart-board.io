import { describe, expect, it } from 'vitest';
import { fitContentFrame, FRAME_PAD } from '../../services/ai/teacherAgent/motion/framing';

describe('page fit on switch', () => {
  const screen = { w: 1440, h: 900 };
  const insets = { top: 64, right: 420, bottom: 0, left: 0 };
  it('shows every block whole, clear of the toolbar and the chat dock', () => {
    const rects = [
      { x: -300, y: -120, w: 1200, h: 700 },
      { x: 1000, y: 500, w: 420, h: 260 },
    ];
    const v = fitContentFrame(rects, screen, insets);
    expect(v).not.toBeNull();
    const f = v!;
    const minX = Math.min(...rects.map((r) => r.x));
    const minY = Math.min(...rects.map((r) => r.y));
    const maxX = Math.max(...rects.map((r) => r.x + r.w));
    const maxY = Math.max(...rects.map((r) => r.y + r.h));
    const eps = 1e-6;
    expect(f.x + minX * f.zoom).toBeGreaterThanOrEqual(insets.left + FRAME_PAD - eps);
    expect(f.x + maxX * f.zoom).toBeLessThanOrEqual(screen.w - insets.right - FRAME_PAD + eps);
    expect(f.y + minY * f.zoom).toBeGreaterThanOrEqual(insets.top + FRAME_PAD - eps);
    expect(f.y + maxY * f.zoom).toBeLessThanOrEqual(screen.h - insets.bottom - FRAME_PAD + eps);
  });
  it('returns null when there is nothing to show', () => {
    expect(fitContentFrame([], screen, insets)).toBeNull();
  });
});
