// Loads the bundled board fonts. The @font-face rules are generated into boardFonts.css
// from the woff2 files in public/fonts, so the board works offline with no external requests.
import './boardFonts.css';
import { BOARD_FONTS } from '../../shared/board/fonts';

/** Only the primary Arabic UI face is preloaded; the rest load on first use. */
const PRIMARY_HREF = '/fonts/cairo/cairo-arabic-400-normal.woff2';

export function preloadPrimaryBoardFont(): void {
  if (typeof document === 'undefined' || document.querySelector('link[data-board-font-preload]')) return;
  const link = document.createElement('link');
  link.rel = 'preload';
  link.as = 'font';
  link.type = 'font/woff2';
  link.crossOrigin = 'anonymous';
  link.href = PRIMARY_HREF;
  link.dataset.boardFontPreload = '1';
  document.head.appendChild(link);
}

/** Resolves once every bundled face has been fetched (or failed); callers redraw after it. */
export function loadAllBoardFonts(): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) return Promise.resolve();
  const sample = 'ابجد Abc 123';
  const loads = BOARD_FONTS.flatMap((font) => [400, 700].map((weight) => document.fonts.load(`${weight} 24px "SB ${font.name}"`, sample)));
  return Promise.all(loads).then(() => undefined, () => undefined);
}
