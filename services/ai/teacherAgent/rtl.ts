/**
 * Text helpers for the AI Teacher's board text. Arabic is right-to-left, mixes with
 * Latin words and numbers, and needs Arabic punctuation. These helpers decide the
 * direction, fix punctuation, keep Latin runs from jumping, and estimate how many
 * lines a text takes so cards and boxes can be sized before they are drawn.
 */

const ARABIC_RE = /[؀-ۿݐ-ݿࢠ-ࣿﭐ-﷿ﹰ-﻿]/;
const ARABIC_ALL_RE = /[؀-ۿݐ-ݿࢠ-ࣿﭐ-﷿ﹰ-﻿]/g;
const LATIN_LETTER_RE = /[A-Za-z]/;

/** Line height used by the board text (matches the rendered node). */
export const TEXT_LINE_HEIGHT = 1.6;
/** Average glyph width as a share of the font size. Deliberately a little wide, so boxes do not overflow. */
export const GLYPH_WIDTH = 0.62;

export const hasArabic = (text: string): boolean => ARABIC_RE.test(text);

/**
 * Direction of a piece of text. Any Arabic letter makes it right-to-left; plain Latin
 * text is left-to-right; numbers and symbols alone default to left-to-right.
 * In an Arabic lesson use `lessonDir`, which keeps English words inside Arabic sentences right-aligned.
 */
export const textDir = (value: string): 'rtl' | 'ltr' => (hasArabic(value) ? 'rtl' : 'ltr');

/** Direction for lesson text: Arabic lessons stay right-to-left even for an English term. */
export const lessonDir = (value: string, isAr: boolean): 'rtl' | 'ltr' => (isAr ? 'rtl' : textDir(value));

/** Text alignment that matches a direction. Right-to-left text starts on the right. */
export const alignFor = (dir: 'rtl' | 'ltr'): 'right' | 'left' => (dir === 'rtl' ? 'right' : 'left');

/**
 * Arabic punctuation for Arabic text: question mark, comma and semicolon.
 * Latin numbers such as 1,000 are left alone, because the comma is not followed by a space.
 */
export function normalizeArabicPunctuation(text: string): string {
  if (!hasArabic(text)) return text;
  return text
    .replace(/\?/g, '؟')
    .replace(/;/g, '؛')
    .replace(/,(?=\s)/g, '،');
}

const ISOLATE_LTR_START = '⁦';
const ISOLATE_END = '⁩';

/** Latin token: letters, digits, subscript and superscript digits, arrows and operators. Runs of tokens are isolated together. */
const LATIN_TOKEN = "[A-Za-z0-9₀-₉⁰-⁹→←↔+=][A-Za-z0-9₀-₉⁰-⁹._\\-/%+=*^()'\"→←↔]*";
const LATIN_RUN_RE = new RegExp(`${LATIN_TOKEN}(?:\\s+${LATIN_TOKEN})*`, 'g');

/**
 * Wrap Latin words, numbers and symbols in a left-to-right isolate inside Arabic text,
 * so "2.5 m/s" or "HTTP" keep their order and the surrounding punctuation stays at the right end.
 */
export function isolateLatinRuns(text: string): string {
  if (!hasArabic(text)) return text;
  return text.replace(LATIN_RUN_RE, (run) => `${ISOLATE_LTR_START}${run}${ISOLATE_END}`);
}

/** Arabic-Indic digits for list numbers in Arabic lessons (1 -> ١). */
export function toArabicDigits(value: number | string): string {
  return String(value).replace(/[0-9]/g, (d) => String.fromCharCode(0x0660 + Number(d)));
}

export interface TextMeasure {
  lines: number;
  height: number;
}

/**
 * Greedy word wrap estimate. Returns the line count and the height the text needs
 * at the given width and font size (line height 1.5, a small pad).
 */
export function measureText(text: string, width: number, fontSize: number): TextMeasure {
  const maxChars = Math.max(1, Math.floor(Math.max(1, width - 8) / (fontSize * GLYPH_WIDTH)));
  const paragraphs = text.split(/\n/);
  let lines = 0;
  for (const paragraph of paragraphs) {
    const words = paragraph.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines += 1;
      continue;
    }
    let current = 0;
    let rowLines = 1;
    for (const word of words) {
      let len = word.length;
      // A word longer than a line breaks across lines.
      while (len > maxChars) {
        if (current > 0) {
          rowLines += 1;
          current = 0;
        }
        rowLines += 1;
        len -= maxChars;
      }
      if (current === 0) {
        current = len;
      } else if (current + 1 + len <= maxChars) {
        current += 1 + len;
      } else {
        rowLines += 1;
        current = len;
      }
    }
    lines += rowLines;
  }
  const count = Math.max(1, lines);
  return { lines: count, height: Math.ceil(count * fontSize * TEXT_LINE_HEIGHT) + 4 };
}

export const escapeHtml = (value: string): string => value
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#39;');

/** Number of Arabic letters in a text. Used by tests and by the lesson label choice. */
export const arabicLetterCount = (text: string): number => (text.match(ARABIC_ALL_RE) || []).length;

/** True when the text has Latin letters and no Arabic (for example an English lesson). */
export const isLatinOnly = (text: string): boolean => LATIN_LETTER_RE.test(text) && !hasArabic(text);
