import { describe, expect, it } from 'vitest';
import { clearLessonProgress, loadLessonProgress, saveLessonProgress } from '../../src/ai/lessonProgress';

function memoryStorage() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
    removeItem: (key: string) => void values.delete(key),
    clear: () => values.clear(),
    key: () => null,
    get length() {
      return values.size;
    },
  } as Storage;
}

describe('lesson progress', () => {
  it('saves and loads an incomplete lesson', () => {
    const storage = memoryStorage();
    saveLessonProgress({ title: 'دورة الماء', stepIndex: 2, total: 0, mode: 'lesson', updatedAt: 1 }, storage);
    expect(loadLessonProgress(storage)).toMatchObject({ title: 'دورة الماء', stepIndex: 2, total: 0 });
  });

  it('does not offer a completed lesson as resumable', () => {
    const storage = memoryStorage();
    saveLessonProgress({ title: 'دورة الماء', stepIndex: 6, total: 7, mode: 'lesson', updatedAt: 1 }, storage);
    expect(loadLessonProgress(storage)).toBeNull();
  });

  it('clears progress and ignores malformed data', () => {
    const storage = memoryStorage();
    saveLessonProgress({ title: 'درس', stepIndex: 0, total: 0, mode: 'lesson', updatedAt: 1 }, storage);
    clearLessonProgress(storage);
    expect(loadLessonProgress(storage)).toBeNull();
    storage.setItem('tab_lesson_progress_v1', '{not json');
    expect(loadLessonProgress(storage)).toBeNull();
  });
});
