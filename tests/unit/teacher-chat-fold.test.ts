import { afterEach, describe, expect, it } from 'vitest';
import { getShellLayout, setShellLayout } from '../../components/shell/boardInsets';
import { insetsFor, SHEET_PEEK_RATIO, SHEET_RATIO } from '../../services/ai/teacherAgent/motion/framing';

const screen = { w: 390, h: 844 };

afterEach(() => {
  setShellLayout({ agentPlacement: 'hidden', sheetPeek: false });
});

describe('chat fold while a lesson builds', () => {
  it('reserves the full phone sheet (42%) when the chat is open and not folded', () => {
    setShellLayout({ agentPlacement: 'bottom', sheetPeek: false });
    expect(insetsFor(screen, true).bottom).toBe(Math.round(844 * SHEET_RATIO));
  });

  it('reserves only a low peek (about 20%) while the chat is folded during a build', () => {
    setShellLayout({ agentPlacement: 'bottom', sheetPeek: true });
    const bottom = insetsFor(screen, true).bottom;
    expect(bottom).toBe(Math.round(844 * SHEET_PEEK_RATIO));
    expect(bottom).toBeLessThan(Math.round(844 * SHEET_RATIO));
  });

  it('gives the board no bottom sheet inset on desktop, where the folded chat is a pill', () => {
    setShellLayout({ agentPlacement: 'hidden', sheetPeek: true });
    expect(insetsFor({ w: 1440, h: 900 }, true).bottom).toBe(0);
    expect(getShellLayout().sheetPeek).toBe(true);
  });
});
