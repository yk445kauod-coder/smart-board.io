// Board font catalogue: pure data and name matching, shared by the app, the agent and tests.
// The woff2 files live in public/fonts/<id>/ and are declared in src/board/boardFonts.css.

export type BoardFontCategory = 'clean' | 'display' | 'handwriting-ar' | 'handwriting-en';

export interface BoardFontDef {
  id: string;
  /** Family name as published (Fontsource / Google Fonts). */
  name: string;
  /** Short label shown on the picker button. */
  label: string;
  category: BoardFontCategory;
}

export const BOARD_FONT_CATEGORIES: { id: BoardFontCategory; labelAr: string; labelEn: string }[] = [
  { id: 'clean', labelAr: 'عادي', labelEn: 'Clean' },
  { id: 'display', labelAr: 'عناوين', labelEn: 'Display' },
  { id: 'handwriting-ar', labelAr: 'خط يد عربي', labelEn: 'Handwriting AR' },
  { id: 'handwriting-en', labelAr: 'خط يد إنجليزي', labelEn: 'Handwriting EN' },
];

export const BOARD_FONTS: BoardFontDef[] = [
  { id: 'cairo', name: 'Cairo', label: 'كايرو', category: 'clean' },
  { id: 'tajawal', name: 'Tajawal', label: 'تجوال', category: 'clean' },
  { id: 'readex-pro', name: 'Readex Pro', label: 'ريدكس', category: 'clean' },
  { id: 'inter', name: 'Inter', label: 'Inter', category: 'clean' },
  { id: 'el-messiri', name: 'El Messiri', label: 'المسيري', category: 'display' },
  { id: 'reem-kufi', name: 'Reem Kufi', label: 'ريم كوفي', category: 'display' },
  { id: 'aref-ruqaa', name: 'Aref Ruqaa', label: 'عارف رقعة', category: 'display' },
  { id: 'playpen-sans-arabic', name: 'Playpen Sans Arabic', label: 'خط مرح', category: 'handwriting-ar' },
  { id: 'katibeh', name: 'Katibeh', label: 'كاتبة', category: 'handwriting-ar' },
  { id: 'lalezar', name: 'Lalezar', label: 'لالزار', category: 'handwriting-ar' },
  { id: 'caveat', name: 'Caveat', label: 'Caveat', category: 'handwriting-en' },
  { id: 'kalam', name: 'Kalam', label: 'Kalam', category: 'handwriting-en' },
  { id: 'patrick-hand', name: 'Patrick Hand', label: 'Patrick', category: 'handwriting-en' },
  { id: 'shadows-into-light', name: 'Shadows Into Light', label: 'Shadows', category: 'handwriting-en' },
  { id: 'gochi-hand', name: 'Gochi Hand', label: 'Gochi', category: 'handwriting-en' },
];

/** Old or alternative names the model or users may type. Keys are normalised (lowercase, no spaces or dashes). */
const ALIASES: Record<string, string> = {
  playpen: 'playpen-sans-arabic',
  playpensans: 'playpen-sans-arabic',
  elmessiri: 'el-messiri',
  messiri: 'el-messiri',
  reemkufi: 'reem-kufi',
  reem: 'reem-kufi',
  arefruqaa: 'aref-ruqaa',
  aref: 'aref-ruqaa',
  readex: 'readex-pro',
  readexpro: 'readex-pro',
  shadows: 'shadows-into-light',
  patrick: 'patrick-hand',
  gochi: 'gochi-hand',
  tajawal: 'tajawal',
  arabic: 'cairo',
};

const normalise = (value: string): string => value.toLowerCase().replace(/^sb\s+/, '').replace(/[\s\-_.'’]+/g, '');

function distance(a: string, b: string): number {
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    let diagonal = prev[0] ?? 0;
    prev[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const above = prev[j] ?? 0;
      prev[j] = Math.min(above + 1, (prev[j - 1] ?? 0) + 1, diagonal + (a[i - 1] === b[j - 1] ? 0 : 1));
      diagonal = above;
    }
  }
  return prev[b.length] ?? 0;
}

/**
 * Maps any reasonable spelling of a catalogue font to its id, or undefined.
 * Accepts the id, the family name, the label, "SB <name>", aliases, and one-letter slips
 * (for example "Carveat" becomes caveat). Unknown names return undefined so the default applies.
 */
export function resolveBoardFont(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const key = normalise(value.trim());
  if (!key) return undefined;
  const exact = BOARD_FONTS.find((font) => [font.id, font.name, font.label].some((name) => normalise(name) === key));
  if (exact) return exact.id;
  if (ALIASES[key]) return ALIASES[key];
  if (key.length < 4) return undefined;
  const scored = BOARD_FONTS.flatMap((font) => [font.id, font.name].map((name) => ({ id: font.id, d: distance(key, normalise(name)) })));
  scored.sort((x, y) => x.d - y.d);
  const best = scored[0];
  if (!best) return undefined;
  const tie = scored.some((entry) => entry.id !== best.id && entry.d === best.d);
  const allowed = Math.max(1, Math.floor(key.length / 5));
  return !tie && best.d <= allowed ? best.id : undefined;
}

/** Fallback tail used by every bundled font: Cairo covers Arabic glyphs a Latin handwriting face lacks. */
const TAIL = '"SB Cairo", Tahoma, sans-serif';

/** CSS font-family list for a font id. Without an id the board keeps its previous look. */
export function boardFontStack(id: string | undefined): string {
  const font = id ? BOARD_FONTS.find((entry) => entry.id === id) : undefined;
  if (!font) return '"IBM Plex Sans Arabic", "SB Cairo", Tahoma, sans-serif';
  return `"SB ${font.name}", ${TAIL}`;
}

export function isArabicText(text: string): boolean {
  return /[؀-ۿ]/.test(text);
}

/** Sensible default per role and language: display titles, clean body text, handwritten notes. */
export function defaultBoardFont(role: 'title' | 'body' | 'note', text = ''): string {
  const arabic = isArabicText(text);
  if (role === 'title') return 'el-messiri';
  if (role === 'note') return arabic ? 'playpen-sans-arabic' : 'caveat';
  return arabic ? 'cairo' : 'inter';
}
