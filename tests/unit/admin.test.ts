import { describe, expect, it } from 'vitest';
import { emptyDoc } from '../../shared/board/model';
import { parseLessonScript, opsToCommands } from '../../shared/ai/protocol';
import { formatActivationCode, hashActivationCode, normalizeActivationCode, randomActivationCode } from '../../shared/admin/code';
import { ELEMENTS } from '../../src/science/elements';

describe('activation codes', () => {
  it('normalises separators and case before hashing', async () => {
    expect(normalizeActivationCode(' sb-abcd-efgh-ijkl ')).toBe('SBABCDEFGHIJKL');
    expect(await hashActivationCode('SB-ABCD-EFGH-IJKL')).toBe(await hashActivationCode('sb abcd efgh ijkl'));
    expect(await hashActivationCode('SB-ABCD-EFGH-IJKL')).toMatch(/^[0-9a-f]{64}$/);
  });

  it('generates a formatted code with an unambiguous alphabet', () => {
    const code = randomActivationCode();
    expect(code).toMatch(/^SB-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
    expect(formatActivationCode('ABCDEFGHIJKL')).toBe('SB-ABCD-EFGH-IJKL');
  });
});

describe('periodic table data', () => {
  it('contains all 118 elements with unique numbers and symbols', () => {
    expect(ELEMENTS).toHaveLength(118);
    expect(new Set(ELEMENTS.map((element) => element.number)).size).toBe(118);
    expect(new Set(ELEMENTS.map((element) => element.symbol)).size).toBe(118);
    expect(ELEMENTS[0]).toMatchObject({ symbol: 'H', name: 'هيدروجين' });
    expect(ELEMENTS[117]).toMatchObject({ symbol: 'Og', number: 118 });
  });
});

describe('agent tool ops', () => {
  it('turns an atlas op into a board tool element through BoardCommand', () => {
    const script = parseLessonScript({
      steps: [{
        title: 'خريطة',
        say: 'نبدأ بمصر',
        ops: [{ op: 'tool', tool: 'atlas', title: 'خريطة مصر', region: 'egypt', x: 900, y: 120 }],
      }],
    });
    const commands = opsToCommands(script, emptyDoc());
    expect(commands).toHaveLength(1);
    const command = commands[0];
    expect(command?.type).toBe('element.add');
    if (command?.type !== 'element.add') throw new Error('unexpected command');
    expect(command.element).toMatchObject({ kind: 'tool', tool: 'atlas', title: 'خريطة مصر', region: 'egypt' });
  });

  it('rejects a tool op with an unknown tool', () => {
    expect(() => parseLessonScript({
      steps: [{ title: 'x', say: 'x', ops: [{ op: 'tool', tool: 'phish', title: 'x' }] }],
    })).toThrow(/validation/);
  });
});
