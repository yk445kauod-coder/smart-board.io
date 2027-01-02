import { escapeHtml } from './format';
import { highlightChange, stepParts } from './steps';

/** Longest formula KaTeX is asked to draw. Longer ones show their source instead. */
export const MAX_TEX_LENGTH = 1200;
/** More formulas than this in one text are shown as source, so one long text cannot stall the board. */
export const MAX_MATH_SPANS = 60;

export interface KatexLike {
  renderToString(tex: string, options: Record<string, unknown>): string;
}

export interface MathSpan {
  start: number;
  end: number;
  tex: string;
  display: boolean;
}

const ARABIC_PUNCT: Record<string, string> = {
  '،': ',',
  '؛': ';',
  '؟': '?',
  '٫': '.',
  '٬': ',',
  ' ': ' ',
};

/** Arabic punctuation and digits inside a formula become the ones KaTeX reads; bidi marks are dropped. */
export function cleanMathSource(tex: string): string {
  return tex
    .replace(/[،؛؟٫٬ ]/g, (char) => ARABIC_PUNCT[char] ?? '')
    .replace(/[‎‏⁦-⁩]/g, '')
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .trim();
}

/** Money, not maths: starts with a digit and carries words (e.g. "5 و", "10 USD"), with no TeX markers. */
const MONEY_TEXT = /^\d[\d.,]*(\s[^\\^_{}$]*)?$/;

function inlineEnd(text: string, open: number): number {
  const first = text[open + 1];
  if (first === undefined || /\s/.test(first)) return -1;
  for (let j = open + 1; j < text.length; j += 1) {
    const char = text[j];
    if (char === '\n') return -1;
    if (char === '$' && text[j - 1] !== '\\') {
      // A closing dollar follows a non-space and is not followed by a digit. Any other unescaped dollar ends the search.
      const closes = !/\s/.test(text[j - 1] ?? '') && !/\d/.test(text[j + 1] ?? '');
      if (!closes || MONEY_TEXT.test(text.slice(open + 1, j))) return -1;
      return j;
    }
  }
  return -1;
}

/** Finds $...$, $$...$$, \(...\) and \[...\] in a text. An escaped dollar is not a delimiter. */
export function findMath(text: string): MathSpan[] {
  const spans: MathSpan[] = [];
  let i = 0;
  while (i < text.length && spans.length < MAX_MATH_SPANS) {
    const char = text[i];
    if (char === '\\') {
      const next = text[i + 1];
      if (next === '(' || next === '[') {
        const close = text.indexOf(next === '(' ? '\\)' : '\\]', i + 2);
        if (close > i + 1) {
          spans.push({ start: i, end: close + 2, tex: text.slice(i + 2, close), display: next === '[' });
          i = close + 2;
          continue;
        }
      }
      i += 2;
      continue;
    }
    if (char === '$') {
      if (text[i + 1] === '$') {
        const close = text.indexOf('$$', i + 2);
        if (close > i + 1) {
          spans.push({ start: i, end: close + 2, tex: text.slice(i + 2, close), display: true });
          i = close + 2;
          continue;
        }
        i += 2;
        continue;
      }
      const end = inlineEnd(text, i);
      if (end > 0) {
        spans.push({ start: i, end: end + 1, tex: text.slice(i + 1, end), display: false });
        i = end + 1;
        continue;
      }
    }
    i += 1;
  }
  return spans;
}

function errorChip(source: string, display: boolean): string {
  return `<span class="tr-math-error${display ? ' tr-display' : ''}" dir="ltr" title="صيغة غير مفهومة">${escapeHtml(source)}</span>`;
}

/** One formula as HTML. An invalid formula becomes a styled chip with its source; it never throws. */
export function mathHtml(katex: KatexLike, tex: string, display: boolean): string {
  const source = cleanMathSource(tex);
  if (!source) return '';
  if (source.length > MAX_TEX_LENGTH) return errorChip(source, display);
  try {
    const html = katex.renderToString(source, {
      displayMode: display,
      throwOnError: true,
      strict: 'ignore',
      trust: false,
      maxSize: 12,
      maxExpand: 1000,
      errorColor: '#b91c1c',
    });
    return `<span class="tr-math ${display ? 'tr-display' : 'tr-inline'}" dir="ltr">${html}</span>`;
  } catch {
    return errorChip(source, display);
  }
}

/**
 * A display equation. A multi-line one becomes steps (each a `.tr-step`), and every step after the first
 * highlights the term that changed since the step before it.
 */
export function mathStepsHtml(katex: KatexLike, tex: string): string {
  const source = cleanMathSource(tex);
  const { env, parts } = stepParts(source);
  if (parts.length < 2) return mathHtml(katex, source, true);
  const wrap = (body: string): string => (env ? `\\begin{${env}}${body}\\end{${env}}` : body);
  const items = parts.map((part, index) => {
    const shown = index > 0 ? highlightChange(parts[index - 1] ?? '', part) : part;
    return `<span class="tr-step" data-step="${index}">${mathHtml(katex, wrap(shown), true)}</span>`;
  });
  return `<span class="tr-steps tr-display" dir="ltr">${items.join('')}</span>`;
}
