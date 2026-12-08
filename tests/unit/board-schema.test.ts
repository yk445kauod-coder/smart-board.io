import { describe, expect, it } from 'vitest';
import { textToBoardCommands } from '../../services/ai/omnirouter/providers';
import { BOARD_W, layoutCommands } from '../../services/ai/omnirouter/boardSchema';
import type { BoardAction } from '../../types';

describe('compact lesson protocol', () => {
  it('normalises short op names used by the compact prompt', () => {
    const commands = textToBoardCommands(JSON.stringify([
      { op: 'title', title: 'دورة الماء' },
      { op: 'write', text: 'تبدأ بالتبخر' },
      { op: 'sticky', text: 'معلومة' },
      { op: 'rect', x: 10, y: 10, w: 100, h: 50 },
      { op: 'mindmap', title: 'المراحل', centerLabel: 'الماء', nodes: [{ id: '1', label: 'تبخر' }] },
      { op: 'list', title: 'خطوات', items: ['أولاً', 'ثانياً'] },
    ]));
    expect(commands.map((command) => command.action)).toEqual([
      'addWordArt', 'addText', 'addSticky', 'addShape', 'addMindMap', 'addList',
    ]);
    expect((commands[0] as { text?: string }).text).toBe('دورة الماء');
    expect((commands[3] as { shapeType?: string }).shapeType).toBe('rectangle');
  });

  it('accepts copy and panel actions and leaves their positions alone', () => {
    const commands = textToBoardCommands(JSON.stringify([
      { action: 'duplicate', id: 'note-1', x: 120, y: 140 },
      { action: 'openPdf' },
      { action: 'openScience' },
      { action: 'openAtlas' },
    ]));
    expect(commands.map((command) => command.action)).toEqual(['duplicate', 'openPdf', 'openScience', 'openAtlas']);
    const laid = layoutCommands(commands as BoardAction[]);
    expect(laid).toEqual(commands);
  });

  it('lays out Arabic content from the right edge', () => {
    const commands = textToBoardCommands(JSON.stringify([
      { op: 'title', title: 'درس' },
      { op: 'mindmap', title: 'خريطة', centerLabel: 'الفكرة', nodes: [{ id: '1', label: 'تعريف' }] },
      { op: 'list', title: 'خطوات', items: ['أولاً', 'ثانياً'] },
    ]));
    const laid = layoutCommands(commands, { rtl: true });
    const content = laid.filter((command) => command.action !== 'addWordArt');
    expect(content[0]?.x).toBeGreaterThan(BOARD_W / 2);
    for (const command of content) {
      expect(command.x).toBeGreaterThanOrEqual(0);
      expect((command.x ?? 0) + 100).toBeLessThanOrEqual(BOARD_W);
    }
  });
});
