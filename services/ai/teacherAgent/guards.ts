import { DIAGRAM_TYPES, type AgentAction } from './schema';
import { applyAgentActions, type AgentBoard } from './executor';

/**
 * Guards for batches that remove many things at once. A batch is destructive when
 * it removes at least DESTRUCTIVE_DELETE_COUNT elements, or every element on the
 * active page. Such a batch only runs when the teacher's own message says so in
 * plain words (for example "delete all" or "امسح الكل"). Otherwise nothing from the
 * batch is applied and the teacher is asked to confirm.
 */

export const DESTRUCTIVE_DELETE_COUNT = 5;

const EXPLICIT_CLEAR_PATTERNS: RegExp[] = [
  /\b(delete|remove|clear|erase|wipe)\s+(all|everything|the\s+whole\s+(board|page))\b/i,
  /\b(all|everything)\s+(of\s+)?(the\s+)?(board|page|elements|items)\s+(should\s+)?(be\s+)?(deleted|removed|cleared)\b/i,
  /امسح\s*(كل|الكل|كلّ|كله|كلها|جميع|جميع\s+العناصر|كل\s+شيء|كل\s+حاجة)/,
  /احذف\s*(كل|الكل|كلّ|كله|كلها|جميع|جميع\s+العناصر|كل\s+شيء|كل\s+حاجة)/,
  /امسح\s+(اللوحة|الصفحة)\s*(كلها|بالكامل|خالص)?/,
  /(احذف|امسح)\s+(اللوحة|الصفحة)\s+(كلها|بالكامل|خالص)/,
];

/** True only when the teacher's own words ask to clear the board or page. */
export function isExplicitClearRequest(message: string): boolean {
  return EXPLICIT_CLEAR_PATTERNS.some((re) => re.test(message));
}

export interface DestructiveCheck {
  destructive: boolean;
  removed: number;
  total: number;
}

/**
 * Count what a batch would remove from the active page. Only delete actions are
 * replayed; group members (a diagram removed by one delete) count too.
 */
export function checkDestructive(board: AgentBoard, actions: AgentAction[]): DestructiveCheck {
  const deletes = actions.filter((a) => a.type === 'delete');
  const total = board.pages[board.active]?.nodes.length ?? 0;
  if (deletes.length === 0 || total === 0) return { destructive: false, removed: 0, total };
  const after = applyAgentActions(board, deletes).board.pages[board.active].nodes.length;
  const removed = total - after;
  const wholePage = removed > 0 && removed >= total;
  return {
    destructive: removed >= DESTRUCTIVE_DELETE_COUNT || wholePage,
    removed,
    total,
  };
}

/** Batch cap so one reply cannot flood the board or spend the request budget. */
export const BUDGET_LIMITS = {
  maxDiagramsPerTurn: 6,
  maxImagesPerTurn: 2,
};

/** Drop diagram or image actions beyond the per-turn budget. Order is kept. */
export function capBudget(actions: AgentAction[]): { actions: AgentAction[]; dropped: number } {
  let diagrams = 0;
  let images = 0;
  let dropped = 0;
  const kept = actions.filter((a) => {
    if (a.type === 'image') {
      images += 1;
      if (images > BUDGET_LIMITS.maxImagesPerTurn) { dropped += 1; return false; }
    } else if ((DIAGRAM_TYPES as readonly string[]).includes(a.type)) {
      diagrams += 1;
      if (diagrams > BUDGET_LIMITS.maxDiagramsPerTurn) { dropped += 1; return false; }
    }
    return true;
  });
  return { actions: kept, dropped };
}
