import { describe, expect, it } from 'vitest';
import { createLessonClock, formatLessonClock } from '../../src/ai/lessonClock';

describe('lesson clock', () => {
  it('starts at the full duration', () => {
    expect(createLessonClock(10)).toEqual({
      totalSeconds: 600,
      elapsedSeconds: 0,
      remainingSeconds: 600,
      progress: 0,
    });
  });

  it('advances and clamps at the end', () => {
    const mid = createLessonClock(10, 301);
    expect(mid.remainingSeconds).toBe(299);
    expect(mid.progress).toBe(50);
    expect(createLessonClock(1, 999).remainingSeconds).toBe(0);
    expect(createLessonClock(1, -2).elapsedSeconds).toBe(0);
  });

  it('formats minutes and seconds', () => {
    expect(formatLessonClock(600)).toBe('10:00');
    expect(formatLessonClock(59)).toBe('00:59');
    expect(formatLessonClock(-3)).toBe('00:00');
  });
});
