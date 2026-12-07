import { describe, expect, it } from 'vitest';
import { applyCommand } from '../../shared/board/reducer';
import { emptyDoc } from '../../shared/board/model';

const first = applyCommand(emptyDoc('T'), { type: 'board.slide.add' });

describe('slides', () => {
  it('creates a first slide from a legacy board', () => {
    expect(first.slides).toHaveLength(2);
    expect(first.activeSlide).toBe(1);
    expect(first.mode).toBe('slides');
  });
  it('duplicates and deletes pages without losing the last one', () => {
    const duplicated = applyCommand(first, { type: 'board.slide.duplicate' });
    expect(duplicated.slides).toHaveLength(3);
    const deleted = applyCommand(duplicated, { type: 'board.slide.delete' });
    expect(deleted.slides).toHaveLength(2);
    expect(() => applyCommand({ ...deleted, slides: [deleted.slides![0]!] }, { type: 'board.slide.delete' })).toThrow();
  });
  it('keeps the active page mirrored', () => {
    const selected = applyCommand(first, { type: 'board.slide.select', index: 0 });
    expect(selected.elements).toEqual(selected.slides![0]!.elements);
    expect(selected.activeSlide).toBe(0);
  });
});
