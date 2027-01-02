import { describe, expect, it } from 'vitest';
import { gradeAnswer, scoreQuiz, shortAnswerMatch } from '../../services/ai/teacherAgent/studio/quiz';
import { createDeck, currentCard, deckIsDone, deckReducer } from '../../services/ai/teacherAgent/studio/flashcards';
import type { StudioQuizQuestion } from '../../services/ai/teacherAgent/studio/schemas';

const mcq: StudioQuizQuestion = { type: 'mcq', question: 'Q', options: ['a', 'b', 'c', 'd'], answer: 2, explanation: 'e', cites: [] };
const short: StudioQuizQuestion = { type: 'short', question: 'Q', answer: 'Mitochondria make energy', explanation: 'e', cites: [] };

describe('quiz grading', () => {
  it('grades MCQ by exact index', () => {
    expect(gradeAnswer(mcq, { type: 'mcq', choice: 2 })).toBe(true);
    expect(gradeAnswer(mcq, { type: 'mcq', choice: 1 })).toBe(false);
  });

  it('grades a short answer by key words', () => {
    expect(shortAnswerMatch('Mitochondria make energy', 'the mitochondria makes energy')).toBe(true);
    expect(shortAnswerMatch('Mitochondria make energy', 'no idea')).toBe(false);
    expect(gradeAnswer(short, { type: 'mcq', choice: 0 })).toBe(false);
  });

  it('scores percent, answered count and wrong indexes', () => {
    const score = scoreQuiz(4, [true, false, undefined, true]);
    expect(score).toEqual({ answered: 3, correct: 2, total: 4, percent: 50, wrong: [1] });
  });

  it('scores zero questions as 0 percent', () => {
    expect(scoreQuiz(0, []).percent).toBe(0);
  });
});

describe('flashcard state machine', () => {
  it('flips, then moves a known card out of the round', () => {
    let s = createDeck(3);
    expect(currentCard(s)).toBe(0);
    s = deckReducer(s, { type: 'flip' });
    expect(s.flipped).toBe(true);
    s = deckReducer(s, { type: 'know' });
    expect(s.known).toEqual([0]);
    expect(s.flipped).toBe(false);
    expect(currentCard(s)).toBe(1);
  });

  it('keeps unknown cards for the next round and skips known ones', () => {
    let s = createDeck(3);
    s = deckReducer(s, { type: 'unknown' });
    s = deckReducer(s, { type: 'know' });
    s = deckReducer(s, { type: 'know' });
    expect(deckIsDone(s)).toBe(true);
    s = deckReducer(s, { type: 'nextRound' });
    expect(s.queue).toEqual([0]);
    expect(s.round).toBe(2);
    s = deckReducer(s, { type: 'know' });
    expect(s.known.sort()).toEqual([0, 1, 2]);
    expect(s.unknown).toEqual([]);
  });

  it('does not start a new round when nothing is unknown', () => {
    let s = createDeck(1);
    s = deckReducer(s, { type: 'know' });
    expect(deckReducer(s, { type: 'nextRound' })).toBe(s);
  });

  it('ignores actions on a finished round and resets cleanly', () => {
    let s = createDeck(1);
    s = deckReducer(s, { type: 'know' });
    expect(deckReducer(s, { type: 'flip' })).toBe(s);
    const reset = deckReducer(s, { type: 'reset' });
    expect(reset.queue).toEqual([0]);
    expect(reset.known).toEqual([]);
  });
});
