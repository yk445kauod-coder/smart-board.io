import { describe, expect, it } from 'vitest';
import {
  boardKey,
  canRedo,
  canUndo,
  emptyHistory,
  HISTORY_LIMIT,
  recordHistory,
  redoHistory,
  undoHistory,
  type BoardHistory,
} from '../../services/boardHistory';

type Snap = { nodes: Array<{ id: string }>; edges: Array<{ id: string }> };

const snap = (...ids: string[]): Snap => ({ nodes: ids.map((id) => ({ id })), edges: [] });
const same = (a: Snap, b: Snap) => boardKey(a.nodes, a.edges) === boardKey(b.nodes, b.edges);

/** Start from an empty board, then make each change in turn, as the board does on each settled change. */
function run(changes: Snap[], start: Snap = snap()): BoardHistory<Snap> {
  let h = recordHistory(emptyHistory<Snap>(), start, same);
  for (const change of changes) h = recordHistory(h, change, same);
  return h;
}

describe('board history', () => {
  it('treats the first board as the baseline, not an undo step', () => {
    const h = run([]);
    expect(h.present).toEqual(snap());
    expect(canUndo(h)).toBe(false);
  });

  it('one undo reverts exactly one change (no no-op first press)', () => {
    const h = run([snap('a'), snap('a', 'b')]);
    expect(canUndo(h)).toBe(true);
    const once = undoHistory(h);
    expect(once.present).toEqual(snap('a'));
    const twice = undoHistory(once);
    expect(twice.present).toEqual(snap());
    expect(canUndo(twice)).toBe(false);
  });

  it('undoes the first change made on a blank board', () => {
    const h = undoHistory(run([snap('a')]));
    expect(h.present).toEqual(snap());
  });

  it('redo re-applies the undone change, and undo again goes back', () => {
    const h = run([snap('a'), snap('a', 'b')]);
    const undone = undoHistory(h);
    const redone = redoHistory(undone);
    expect(redone.present).toEqual(snap('a', 'b'));
    expect(canRedo(redone)).toBe(false);
    expect(undoHistory(redone).present).toEqual(snap('a'));
  });

  it('a new change after an undo clears the redo stack', () => {
    const undone = undoHistory(run([snap('a'), snap('a', 'b')]));
    const branched = recordHistory(undone, snap('a', 'c'), same);
    expect(canRedo(branched)).toBe(false);
    expect(branched.present).toEqual(snap('a', 'c'));
  });

  it('ignores a change that leaves the board the same', () => {
    const h = run([snap('a')]);
    expect(recordHistory(h, snap('a'), same)).toBe(h);
  });

  it('one agent batch (one change, many items) is one undo step', () => {
    // A batch adds three items in one update: the history sees a single change.
    const h = run([snap('a', 'b', 'c', 'd')], snap('a'));
    const back = undoHistory(h);
    expect(back.present).toEqual(snap('a'));
    expect(canUndo(back)).toBe(false);
  });

  it('undo and redo do nothing when there is nothing to step through', () => {
    const h = run([]);
    expect(undoHistory(h)).toBe(h);
    expect(redoHistory(h)).toBe(h);
    const empty = emptyHistory<Snap>();
    expect(undoHistory(empty)).toBe(empty);
    expect(redoHistory(empty)).toBe(empty);
  });

  it('keeps at most HISTORY_LIMIT undo steps', () => {
    const changes = Array.from({ length: HISTORY_LIMIT + 10 }, (_, i) => snap(`n${i}`));
    const h = run(changes);
    expect(h.past.length).toBe(HISTORY_LIMIT);
    expect(h.present).toEqual(changes[changes.length - 1]);
  });
});

describe('boardKey', () => {
  it('ignores selection, measured size and dragging flags', () => {
    const plain = boardKey([{ id: 'a', type: 'text', position: { x: 1, y: 2 }, data: { text: 'x' } } as never], []);
    const noisy = boardKey(
      [{ id: 'a', type: 'text', position: { x: 1, y: 2 }, data: { text: 'x' }, selected: true, dragging: true, width: 50, height: 20 } as never],
      [],
    );
    expect(noisy).toBe(plain);
  });

  it('changes when a position or text changes', () => {
    const base = boardKey([{ id: 'a', position: { x: 1, y: 2 }, data: { text: 'x' } } as never], []);
    expect(boardKey([{ id: 'a', position: { x: 2, y: 2 }, data: { text: 'x' } } as never], [])).not.toBe(base);
    expect(boardKey([{ id: 'a', position: { x: 1, y: 2 }, data: { text: 'y' } } as never], [])).not.toBe(base);
  });
});
