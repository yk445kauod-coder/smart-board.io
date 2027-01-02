import { normalizeForMatch } from './sources';
import type { StudioQuizQuestion } from './schemas';

/**
 * Quiz grading. MCQ is an exact index match. A short answer counts as right when
 * at least 60% of the key words of the model answer appear in the typed text.
 */

export type QuizResponse =
  | { type: 'mcq'; choice: number }
  | { type: 'short'; text: string };

export const SHORT_ANSWER_THRESHOLD = 0.6;

const keyWords = (text: string): string[] => normalizeForMatch(text)
  .split(' ')
  .filter((w) => w.length > 2);

export function shortAnswerMatch(expected: string, typed: string): boolean {
  const want = keyWords(expected);
  if (want.length === 0) return normalizeForMatch(typed) === normalizeForMatch(expected) && normalizeForMatch(typed) !== '';
  const got = new Set(keyWords(typed));
  if (got.size === 0) return false;
  const hits = want.filter((w) => got.has(w)).length;
  return hits / want.length >= SHORT_ANSWER_THRESHOLD;
}

export function gradeAnswer(question: StudioQuizQuestion, response: QuizResponse): boolean {
  if (question.type === 'mcq') {
    return response.type === 'mcq' && response.choice === question.answer;
  }
  return response.type === 'short' && shortAnswerMatch(question.answer, response.text);
}

export interface QuizScore {
  answered: number;
  correct: number;
  total: number;
  percent: number;
  /** Indexes of the questions answered wrongly, in quiz order. */
  wrong: number[];
}

/** grades[i] is undefined when question i was not answered. */
export function scoreQuiz(total: number, grades: Array<boolean | undefined>): QuizScore {
  let answered = 0;
  let correct = 0;
  const wrong: number[] = [];
  for (let i = 0; i < total; i += 1) {
    const grade = grades[i];
    if (grade === undefined) continue;
    answered += 1;
    if (grade) correct += 1;
    else wrong.push(i);
  }
  return {
    answered,
    correct,
    total,
    percent: total === 0 ? 0 : Math.round((correct / total) * 100),
    wrong,
  };
}
