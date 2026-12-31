import type { AgentAction } from '../schema';
import { applyAgentActions, type AgentBoard } from '../executor';
import type { MindMapShape, StudioSummaryShape, StudioCardShape } from './types';

/**
 * Thin adapter from Studio outputs to board actions. The Studio only builds
 * actions; the existing executor lays them out and the caller commits the board.
 * The mind map goes through one function so the canvas layout can be swapped
 * later without touching the generators.
 */

export function summaryCardActions(summary: StudioSummaryShape, isAr: boolean): AgentAction[] {
  const items = summary.sections.map((s) => s.heading).slice(0, 8);
  return [{
    type: 'card',
    kind: 'summary',
    title: summary.title,
    body: summary.short,
    items,
  } as AgentAction];
}

/** Sticky-note grid: one note per card, "front" then "back". The executor places them. */
export function flashcardNoteActions(cards: StudioCardShape[], isAr: boolean): AgentAction[] {
  return cards.slice(0, 12).map((c) => ({
    type: 'note',
    text: `${c.front}\n— ${c.back}`,
    w: 260,
  } as AgentAction));
}

export function mindMapActions(tree: MindMapShape): AgentAction[] {
  return [{
    type: 'mindMap',
    center: tree.center,
    branches: tree.branches.map((b) => ({ label: b.label, children: b.children ?? [] })),
  } as AgentAction];
}

/** Applies actions to a board in memory. Returns the same board when nothing could be placed. */
export function applyStudioActions(board: AgentBoard, actions: AgentAction[], isAr: boolean): { board: AgentBoard; applied: number } {
  if (actions.length === 0) return { board, applied: 0 };
  try {
    const result = applyAgentActions(board, actions, { isAr });
    return { board: result.board, applied: result.applied };
  } catch {
    return { board, applied: 0 };
  }
}
