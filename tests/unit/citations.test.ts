import { describe, expect, it } from 'vitest';
import { emptyDoc } from '../../shared/board/model';
import { citationCommands } from '../../shared/ai/citations';
import { applyCommand } from '../../shared/board/reducer';

describe('citationCommands', () => {
  it('adds a readable source line inside the board', () => {
    const [command] = citationCommands([
      { title: 'دورة الماء', url: 'https://ar.wikipedia.org/wiki/دورة_الماء' },
      { title: 'التبخر', url: 'https://ar.wikipedia.org/wiki/تبخر' },
    ], emptyDoc());

    expect(command?.type).toBe('element.add');
    if (command?.type !== 'element.add' || command.element.kind !== 'text') throw new Error('expected text command');
    expect(command.element.text).toContain('دورة الماء');
    expect(command.element.text).toContain('التبخر');
    expect(command.element.x).toBeGreaterThanOrEqual(0);
    expect(command.element.y).toBeGreaterThanOrEqual(0);

    const doc = applyCommand(emptyDoc(), command);
    expect(doc.elements).toHaveLength(1);
  });

  it('ignores blank sources', () => {
    expect(citationCommands([{ title: '  ', url: '' }], emptyDoc())).toEqual([]);
  });
});
