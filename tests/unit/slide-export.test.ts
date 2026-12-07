import { describe, expect, it } from 'vitest';
import { applyCommand } from '../../shared/board/reducer';
import { emptyDoc } from '../../shared/board/model';
import { slideFileName, slidePages } from '../../src/board/exportSlides';

describe('slide export helpers', () => {
  it('returns one page for a legacy board', () => {
    expect(slidePages(emptyDoc('درس'))).toHaveLength(1);
  });
  it('returns every slide in order', () => {
    let doc = applyCommand(emptyDoc('درس'), { type: 'board.mode', mode: 'slides' });
    doc = applyCommand(doc, { type: 'board.slide.add' });
    doc = applyCommand(doc, { type: 'board.slide.add' });
    expect(slidePages(doc)).toHaveLength(3);
    expect(slidePages(doc).map((_, index) => slideFileName(doc.title, index, 'png'))).toEqual(['درس-01.png', 'درس-02.png', 'درس-03.png']);
  });
});
