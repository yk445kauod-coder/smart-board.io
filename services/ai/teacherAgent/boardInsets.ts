/**
 * The one registration point for the board's safe insets (the part of the board the chat dock
 * covers). The camera tour reads the insets through this. The shell branch (ui-ux-pro) will
 * replace getBoardSafeInsets() with the real dock measurement; until then it returns null,
 * so the fallback bottom inset applies and the dock never hides the work.
 */
import { setSafeInsetsSource, type SafeInsets } from './cameraTour';

export function getBoardSafeInsets(): Partial<SafeInsets> | null {
  return null;
}

let registered = false;

/** Registers getBoardSafeInsets with the camera. Safe to call more than once. */
export function registerBoardSafeInsets(): void {
  if (registered) return;
  registered = true;
  setSafeInsetsSource(getBoardSafeInsets);
}
