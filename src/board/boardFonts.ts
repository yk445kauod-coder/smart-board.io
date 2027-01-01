// Loads the bundled board fonts. The @font-face rules are generated into boardFonts.css
// from the woff2 files in public/fonts, so the board works offline with no external requests.
import './boardFonts.css';
import { BOARD_FONTS, resolveBoardFont } from '../../shared/board/fonts';

/** Only the primary Arabic UI face is preloaded; the rest load on first use. */
const PRIMARY_HREF = '/fonts/cairo/cairo-arabic-400-normal.woff2';

/** Sample text that pulls in the Arabic and Latin subsets and the digits. */
export const BOARD_FONT_SAMPLE = 'ابجد Abc 123';

/** Regular for body text, bold for titles. */
const WEIGHTS = [400, 700] as const;

/** Cairo is the Arabic fallback tail of every board font, so it is always loaded with the rest. */
const ALWAYS_ID = 'cairo';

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

/**
 * The document.fonts.load() specs needed to draw the given font ids: their faces at each weight,
 * plus Cairo. Unknown or empty ids are ignored, and each family appears once. Pure, so it can be tested.
 */
export function boardFontLoadPlan(ids: readonly (string | undefined)[]): string[] {
  const wanted = new Set<string>([ALWAYS_ID]);
  for (const id of ids) {
    const resolved = id ? resolveBoardFont(id) : undefined;
    if (resolved) wanted.add(resolved);
  }
  return BOARD_FONTS.filter((font) => wanted.has(font.id)).flatMap((font) => WEIGHTS.map((weight) => `${weight} 24px "SB ${font.name}"`));
}

/** Specs already fetched in this page, so a family is never asked for twice. */
const loadedSpecs = new Set<string>();

/**
 * Resolves once the faces for these font ids are ready (or have failed). Callers re-layout text after it.
 * Only the families named here are fetched, so a board that uses two fonts never pulls in the other thirteen.
 */
export function loadBoardFonts(ids: readonly (string | undefined)[]): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) return Promise.resolve();
  const pending = boardFontLoadPlan(ids).filter((spec) => !loadedSpecs.has(spec));
  return Promise.all(pending.map((spec) => document.fonts.load(spec, BOARD_FONT_SAMPLE).then(() => { loadedSpecs.add(spec); }))).then(() => undefined, () => undefined);
}
