/**
 * Undo/redo history for the board, as a pure state machine.
 *
 * `present` is the board the user sees. Each settled change pushes the previous
 * board onto `past`, so one Undo returns exactly one step back and one Redo
 * re-applies it. An agent batch is one change (the caller commits the whole
 * batch in one state update), so one Undo reverts one batch.
 */

export type BoardHistory<T> = {
  past: T[];
  /** The board currently shown. null until the first board is loaded or recorded. */
  present: T | null;
  future: T[];
};

export const HISTORY_LIMIT = 50;

export function emptyHistory<T>(): BoardHistory<T> {
  return { past: [], present: null, future: [] };
}

/**
 * Record the board as it is now. The first board after an empty history becomes the
 * baseline and is not an undo step. A later change that is the same as `present`
 * is ignored; any other change becomes one undo step and clears the redo stack.
 */
export function recordHistory<T>(
  history: BoardHistory<T>,
  next: T,
  same: (a: T, b: T) => boolean,
): BoardHistory<T> {
  if (history.present === null) return { past: [], present: next, future: [] };
  if (same(history.present, next)) return history;
  return {
    past: [...history.past, history.present].slice(-HISTORY_LIMIT),
    present: next,
    future: [],
  };
}

export function canUndo<T>(history: BoardHistory<T>): boolean {
  return history.past.length > 0 && history.present !== null;
}

export function canRedo<T>(history: BoardHistory<T>): boolean {
  return history.future.length > 0 && history.present !== null;
}

/** Step back one change. Returns the same object when there is nothing to undo. */
export function undoHistory<T>(history: BoardHistory<T>): BoardHistory<T> {
  if (!canUndo(history) || history.present === null) return history;
  const previous = history.past[history.past.length - 1];
  return {
    past: history.past.slice(0, -1),
    present: previous,
    future: [history.present, ...history.future],
  };
}

/** Step forward again after an undo. Returns the same object when there is nothing to redo. */
export function redoHistory<T>(history: BoardHistory<T>): BoardHistory<T> {
  if (!canRedo(history) || history.present === null) return history;
  const [next, ...rest] = history.future;
  return {
    past: [...history.past, history.present],
    present: next,
    future: rest,
  };
}

type KeyedNode = {
  id: string;
  type?: string;
  position?: { x: number; y: number };
  data?: unknown;
  parentNode?: string;
  hidden?: boolean;
};

type KeyedEdge = {
  id: string;
  source: string;
  target: string;
  sourceHandle?: string | null;
  targetHandle?: string | null;
  type?: string;
  label?: unknown;
  data?: unknown;
};

/**
 * A string that changes only when the content of the board changes. Selection,
 * measured sizes and the dragging flag are left out, so they do not create undo steps.
 */
export function boardKey(nodes: readonly KeyedNode[], edges: readonly KeyedEdge[]): string {
  return JSON.stringify([
    nodes.map((n) => [n.id, n.type ?? null, n.position ?? null, n.data ?? null, n.parentNode ?? null, n.hidden ?? false]),
    edges.map((e) => [e.id, e.source, e.target, e.sourceHandle ?? null, e.targetHandle ?? null, e.type ?? null, e.label ?? null, e.data ?? null]),
  ]);
}
