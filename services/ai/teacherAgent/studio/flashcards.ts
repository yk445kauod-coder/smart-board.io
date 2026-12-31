/**
 * Flashcard session as a pure state machine. One round goes through the deck once.
 * "Know" cards leave the round; "still learning" cards are kept in the unknown
 * pile, which becomes the next round when the member asks for it. This is the
 * spaced-repetition-lite part: no dates or scheduling.
 */

export interface DeckState {
  /** Card indexes still to show in this round, in order. */
  queue: number[];
  known: number[];
  unknown: number[];
  flipped: boolean;
  round: number;
  total: number;
}

export type DeckAction =
  | { type: 'flip' }
  | { type: 'know' }
  | { type: 'unknown' }
  | { type: 'nextRound' }
  | { type: 'reset' };

export function createDeck(total: number): DeckState {
  const count = Math.max(0, Math.floor(total));
  return {
    queue: Array.from({ length: count }, (_, i) => i),
    known: [],
    unknown: [],
    flipped: false,
    round: 1,
    total: count,
  };
}

export const deckIsDone = (state: DeckState): boolean => state.queue.length === 0;

/** Index of the card on screen, or -1 when the round is over. */
export const currentCard = (state: DeckState): number => (state.queue.length > 0 ? state.queue[0] : -1);

const withoutValue = (list: number[], value: number) => list.filter((v) => v !== value);
const withValue = (list: number[], value: number) => (list.includes(value) ? list : [...list, value]);

export function deckReducer(state: DeckState, action: DeckAction): DeckState {
  switch (action.type) {
    case 'flip':
      if (deckIsDone(state)) return state;
      return { ...state, flipped: !state.flipped };
    case 'know': {
      if (deckIsDone(state)) return state;
      const card = state.queue[0];
      return {
        ...state,
        queue: state.queue.slice(1),
        known: withValue(state.known, card),
        unknown: withoutValue(state.unknown, card),
        flipped: false,
      };
    }
    case 'unknown': {
      if (deckIsDone(state)) return state;
      const card = state.queue[0];
      return {
        ...state,
        queue: state.queue.slice(1),
        unknown: withValue(state.unknown, card),
        known: withoutValue(state.known, card),
        flipped: false,
      };
    }
    case 'nextRound': {
      // Only the unknown pile comes back; known cards stay known.
      if (!deckIsDone(state) || state.unknown.length === 0) return state;
      return { ...state, queue: [...state.unknown], flipped: false, round: state.round + 1 };
    }
    case 'reset':
      return createDeck(state.total);
    default:
      return state;
  }
}
