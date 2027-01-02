import { describe, expect, it } from 'vitest';
import type { AgentBoard } from '../../services/ai/teacherAgent/executor';
import { agentRegistry } from '../../services/ai/teacherAgent/tools';
import { runToolBatch } from '../../services/ai/teacherAgent/tools/registry';
import { HAND_DESIGNS, placeCall } from '../../services/ai/teacherAgent/tools/handDesigns';
import { DESIGN_MAX_PARTS, type DesignStore } from '../../services/ai/teacherAgent/model3d/design';

const emptyBoard = (): AgentBoard => ({ active: 0, pages: [{ id: 'p1', name: 'Page 1', nodes: [], edges: [] }] });

describe('hand-written designs go through the tools', () => {
  for (const d of HAND_DESIGNS) {
    it(`${d.id} builds, checks and is placed on the board`, () => {
      const models: DesignStore = new Map();
      const out = runToolBatch(agentRegistry(), [...d.calls, placeCall(d)], { board: emptyBoard(), models }, { isAr: true });
      expect(out.results.filter((r) => r.isError).map((r) => r.content[0].text)).toEqual([]);
      expect(out.ok).toBe(true);
      const design = models.get(d.id);
      expect(design).toBeDefined();
      expect(design!.parts.length).toBeGreaterThan(1);
      expect(design!.parts.length).toBeLessThanOrEqual(DESIGN_MAX_PARTS);
      expect(out.board.pages[0].nodes.some((n) => n.type === 'model3d')).toBe(true);
    });
  }

  it('a design with one bad part is refused and nothing is placed', () => {
    const d = HAND_DESIGNS[0];
    const models: DesignStore = new Map();
    const out = runToolBatch(agentRegistry(), [...d.calls, { name: 'model.add_part', arguments: { design: 'water', id: 'X', kind: 'pyramid' } }, placeCall(d)], { board: emptyBoard(), models }, { isAr: true });
    expect(out.ok).toBe(false);
    expect(out.board.pages[0].nodes.length).toBe(0);
    expect(models.size).toBe(0);
  });
});
