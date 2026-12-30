import { describe, expect, it } from 'vitest';
import { lessonDoneNote } from '../../services/ai/teacherAgent/agent';

describe('lessonDoneNote', () => {
  it('reports a full lesson without a stop note', () => {
    const text = lessonDoneNote(false, 'Photosynthesis', 3, 3, null);
    expect(text).toContain('3 of 3 pages');
    expect(text).not.toContain('stopped');
  });

  it('names the failed page and the pages not added when a later page fails', () => {
    const text = lessonDoneNote(false, 'Photosynthesis', 3, 4, { pageNo: 4, reason: 'Could not build this page' });
    expect(text).toContain('3 of 4 pages');
    expect(text).toContain('page 4');
    expect(text).toContain('pages 4 to 4 were not added');
  });

  it('writes the Arabic note with the page number', () => {
    const text = lessonDoneNote(true, 'البناء الضوئي', 3, 4, { pageNo: 4, reason: 'تعذّر بناء هذه الصفحة' });
    expect(text).toContain('3 من 4 صفحات');
    expect(text).toContain('الصفحة 4');
  });
});
