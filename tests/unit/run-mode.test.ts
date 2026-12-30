import { describe, expect, it } from 'vitest';
import {
  TOOLBAR_HIDE_MS,
  isExitKey,
  runLayoutOnEnter,
  shouldLeaveRunOnFullscreenChange,
  toolbarVisible,
} from '../../services/runMode';

describe('run mode state', () => {
  it('restores nothing but the tool and keeps the AI sheet closed while running', () => {
    expect(runLayoutOnEnter({ activeTool: 'pen', chatOpen: true })).toEqual({ activeTool: 'pen', chatOpen: false });
    expect(runLayoutOnEnter({ activeTool: 'pointer', chatOpen: false })).toEqual({ activeTool: 'pointer', chatOpen: false });
  });

  it('shows the mini toolbar right after activity and hides it after the pause', () => {
    const last = 10_000;
    expect(toolbarVisible(last, last)).toBe(true);
    expect(toolbarVisible(last, last + TOOLBAR_HIDE_MS - 1)).toBe(true);
    expect(toolbarVisible(last, last + TOOLBAR_HIDE_MS)).toBe(false);
  });

  it('accepts a custom hide delay', () => {
    expect(toolbarVisible(0, 500, 400)).toBe(false);
    expect(toolbarVisible(0, 300, 400)).toBe(true);
  });

  it('treats Escape as the exit key and nothing else', () => {
    expect(isExitKey('Escape')).toBe(true);
    expect(isExitKey('Esc')).toBe(true);
    expect(isExitKey('Enter')).toBe(false);
    expect(isExitKey('a')).toBe(false);
  });

  it('leaves run only when native full screen was used and the browser has left it', () => {
    expect(shouldLeaveRunOnFullscreenChange(true, null, true)).toBe(true);
    expect(shouldLeaveRunOnFullscreenChange(true, {}, true)).toBe(false);
    expect(shouldLeaveRunOnFullscreenChange(true, null, false)).toBe(false);
    expect(shouldLeaveRunOnFullscreenChange(false, null, true)).toBe(false);
  });
});
