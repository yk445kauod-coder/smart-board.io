import { describe, expect, it } from 'vitest';
import { BoardDoc, emptyDoc } from '../../shared/board/model';
import { applyCommand } from '../../shared/board/reducer';
import { opsToCommands, parseLessonScript } from '../../shared/ai/protocol';

const markdown = '# دورة الماء\n\n## أهداف\n- التبخر\n- التكاثف\n\n| مرحلة | الوصف |\n|---|---|\n| التبخر | ... |\n\n$$H_2O$$';

describe('document-like lesson', () => {
  it('defaults old boards to canvas and stores markdown mode', () => {
    expect(emptyDoc().mode).toBe('canvas');
    const parsed = BoardDoc.parse({ version: 1, title: 'قديمة', background: '#ffffff', elements: [] });
    expect(parsed.mode).toBe('canvas');
    const next = applyCommand(parsed, { type: 'board.document', markdown, mode: 'document' });
    expect(next.mode).toBe('document');
    expect(next.document).toBe(markdown);
    expect(applyCommand(next, { type: 'board.mode', mode: 'timeline' }).mode).toBe('timeline');
  });

  it('emits a new-board command without mutating the current board', () => {
    const base = emptyDoc();
    const script = parseLessonScript({
      steps: [{ title: 'سبورة جديدة', say: 'سأفتح سبورة جديدة', ops: [{ op: 'newBoard', title: 'الكسور' }] }],
    }, { requireVisual: true });
    const commands = opsToCommands(script, base);
    expect(commands).toEqual([{ type: 'board.new', title: 'الكسور' }]);
    expect(applyCommand(base, commands[0]!)).toEqual(base);
  });

  it('turns a markdown AI op into a document command without canvas elements', () => {
    const script = parseLessonScript({
      steps: [{ title: 'درس مستند', say: 'نبدأ', ops: [{ op: 'markdown', markdown, mode: 'document' }] }],
    }, { requireVisual: true });
    const commands = opsToCommands(script, emptyDoc());
    expect(commands).toEqual([{ type: 'board.document', markdown, mode: 'document' }]);
  });
});
