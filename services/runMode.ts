/**
 * Run Board (presentation mode) state helpers. The pure functions here are
 * unit tested; the DOM helpers only wrap the Fullscreen API.
 */

/** How long the mini toolbar stays visible after the last pointer or key activity. */
export const TOOLBAR_HIDE_MS = 2500;

/** The board layout to bring back when the member leaves Run mode. */
export interface RunLayout {
  activeTool: string;
  chatOpen: boolean;
}

/** Layout to show while running: the AI sheet is closed so the board is clean. */
export function runLayoutOnEnter(current: RunLayout): RunLayout {
  return { activeTool: current.activeTool, chatOpen: false };
}

export function toolbarVisible(lastActivityAt: number, now: number, hideAfterMs = TOOLBAR_HIDE_MS): boolean {
  return now - lastActivityAt < hideAfterMs;
}

export function isExitKey(key: string): boolean {
  return key === 'Escape' || key === 'Esc';
}

/**
 * True when Run mode was entered with native full screen and the browser has
 * just left it (its own Escape or a window control), so the layout must restore.
 */
export function shouldLeaveRunOnFullscreenChange(
  running: boolean,
  fullscreenElement: unknown,
  enteredNativeFullscreen: boolean,
): boolean {
  return running && enteredNativeFullscreen && !fullscreenElement;
}

/**
 * Asks the browser for full screen. Must be called synchronously from the click
 * handler. Resolves true when native full screen is active, false when the caller
 * should fall back to the CSS full-page layout.
 */
export async function requestRunFullscreen(target: HTMLElement): Promise<boolean> {
  try {
    if (typeof target.requestFullscreen !== 'function') return false;
    if (typeof document !== 'undefined' && document.fullscreenElement) return true;
    await target.requestFullscreen();
    return true;
  } catch {
    return false;
  }
}

/** Leaves native full screen if it is active. Safe to call when it is not. */
export function leaveNativeFullscreen(): void {
  if (typeof document === 'undefined') return;
  if (document.fullscreenElement && typeof document.exitFullscreen === 'function') {
    void document.exitFullscreen().catch(() => undefined);
  }
}
