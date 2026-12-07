import { describe, expect, it } from 'vitest';
import { applyCommand } from '../../shared/board/reducer';
import { emptyDoc } from '../../shared/board/model';

describe('board modes', () => {
  it('accepts infinite and visuals modes', () => {
    expect(applyCommand(emptyDoc('T'), { type: 'board.mode', mode: 'infinite' }).mode).toBe('infinite');
    expect(applyCommand(emptyDoc('T'), { type: 'board.mode', mode: 'visuals' }).mode).toBe('visuals');
  });
  it('creates a slide deck when switching to slides', () => {
    const next = applyCommand(emptyDoc('T'), { type: 'board.mode', mode: 'slides' });
    expect(next.slides).toHaveLength(1);
    expect(next.activeSlide).toBe(0);
  });
});
