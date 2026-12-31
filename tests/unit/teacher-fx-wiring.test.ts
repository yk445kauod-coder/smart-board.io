import { describe, expect, it } from 'vitest';
import { FALLBACK_SAFE_INSETS, readSafeInsets, setSafeInsetsSource } from '../../services/ai/teacherAgent/cameraTour';
import { getBoardSafeInsets, registerBoardSafeInsets } from '../../services/ai/teacherAgent/boardInsets';

describe('board safe insets: one registration point', () => {
  it('uses the bottom dock fallback until the shell registers a measurement', () => {
    setSafeInsetsSource(null);
    expect(getBoardSafeInsets()).toBeNull();
    expect(readSafeInsets()).toEqual(FALLBACK_SAFE_INSETS);
  });

  it('reads the shell measurement once registered', () => {
    registerBoardSafeInsets();
    registerBoardSafeInsets();
    setSafeInsetsSource(() => ({ top: 0, right: 0, bottom: 200, left: 0 }));
    expect(readSafeInsets().bottom).toBe(200);
    setSafeInsetsSource(null);
  });
});
