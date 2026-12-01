export interface LessonClock {
  totalSeconds: number;
  elapsedSeconds: number;
  remainingSeconds: number;
  progress: number;
}

export function createLessonClock(durationMinutes: number, elapsedSeconds = 0): LessonClock {
  const totalSeconds = Math.max(1, Math.round(durationMinutes * 60));
  const elapsed = Math.min(totalSeconds, Math.max(0, Math.floor(elapsedSeconds)));
  return {
    totalSeconds,
    elapsedSeconds: elapsed,
    remainingSeconds: totalSeconds - elapsed,
    progress: Math.round((elapsed / totalSeconds) * 100),
  };
}

export function formatLessonClock(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds));
  const minutes = Math.floor(safe / 60);
  return `${String(minutes).padStart(2, '0')}:${String(safe % 60).padStart(2, '0')}`;
}
