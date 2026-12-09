export interface LessonProgress {
  title: string;
  stepIndex: number;
  total: number;
  mode: string;
  updatedAt: number;
}

const KEY = 'tab_lesson_progress_v1';

function storageOrNull(storage?: Storage): Storage | null {
  if (storage) return storage;
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

function clean(value: unknown): LessonProgress | null {
  if (!value || typeof value !== 'object') return null;
  const record = value as Record<string, unknown>;
  const title = typeof record.title === 'string' ? record.title.trim().slice(0, 200) : '';
  const stepIndex = Number(record.stepIndex);
  const total = Number(record.total);
  const mode = typeof record.mode === 'string' ? record.mode.slice(0, 20) : 'lesson';
  const updatedAt = Number(record.updatedAt);
  if (!title || !Number.isInteger(stepIndex) || stepIndex < 0) return null;
  if (!Number.isInteger(total) || total < 0) return null;
  if (total > 0 && stepIndex >= total - 1) return null;
  return { title, stepIndex, total, mode, updatedAt: Number.isFinite(updatedAt) ? updatedAt : Date.now() };
}

export function loadLessonProgress(storage?: Storage): LessonProgress | null {
  const store = storageOrNull(storage);
  if (!store) return null;
  try {
    const raw = store.getItem(KEY);
    return raw ? clean(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

export function saveLessonProgress(progress: LessonProgress, storage?: Storage): void {
  const store = storageOrNull(storage);
  if (!store) return;
  try {
    store.setItem(KEY, JSON.stringify(progress));
  } catch {
    // Progress is a convenience; storage quota must never break the lesson.
  }
}

export function clearLessonProgress(storage?: Storage): void {
  const store = storageOrNull(storage);
  if (!store) return;
  try {
    store.removeItem(KEY);
  } catch {
    // ignore
  }
}
