import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { readReply, repairModelArgs } from '../../services/ai/teacherAgent/toolLoop';

const FIXTURES = join(__dirname, '..', 'fixtures', 'teacher-live');
const board = { pages: [{ id: 'p1', name: 'p', nodes: [], edges: [] }], active: 0 } as never;

describe('model argument repair from real keyless replies', () => {
  it('turns dotted ids, uppercase part ids and colour names into valid arguments', () => {
    expect(repairModelArgs('model.create', { id: 'molecule.water' })).toEqual({ id: 'molecule_water' });
    expect(repairModelArgs('model.add_part', { design: 'molecule.water', id: 'O', kind: 'atom' }))
      .toEqual({ design: 'molecule_water', id: 'o', kind: 'sphere' });
    expect(repairModelArgs('model.set_material', { design: 'molecule_water', part: 'H1', color: 'white' }))
      .toEqual({ design: 'molecule_water', part: 'h1', colour: '#ffffff' });
    expect(repairModelArgs('board.text', { text: 'x' })).toEqual({ text: 'x' });
  });

  it('parses the saved water lesson reply without errors', () => {
    const fixture = JSON.parse(readFileSync(join(FIXTURES, 'real-keyless-water-3d-ar.json'), 'utf8')) as { text: string };
    const reply = readReply(fixture.text, board, true);
    expect(reply.errors ?? []).toEqual([]);
    expect(reply.actions.length).toBeGreaterThan(0);
  });
});
