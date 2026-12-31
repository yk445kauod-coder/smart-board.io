import { escapeHtml, resolveFormat, type RichFormat } from './format';
import { normalizeRichSource } from './normalize';
import { findMath, mathHtml, mathStepsHtml, type KatexLike } from './math';
import { markdownToHtml } from './markdown';
import { sanitizeRichHtml } from './sanitize';
import { loadKatex } from './latex';

export interface RichRender {
  format: RichFormat;
  html: string;
}

const LATEX_HINT = /\\[a-zA-Z]+|[\^_]/;

function textHtml(text: string): string {
  return escapeHtml(text).replace(/\n/g, '<br />');
}

/** Prose with formulas in it. Text is escaped; each formula is drawn by KaTeX or shown as a chip. */
function latexHtml(source: string, katex: KatexLike): string {
  const spans = findMath(source);
  if (spans.length === 0) {
    const whole = LATEX_HINT.test(source) ? mathStepsHtml(katex, source) : textHtml(source);
    return `<div class="tr-body" dir="auto">${whole}</div>`;
  }
  let out = '';
  let last = 0;
  for (const span of spans) {
    out += textHtml(source.slice(last, span.start));
    out += span.display ? mathStepsHtml(katex, span.tex) : mathHtml(katex, span.tex, false);
    last = span.end;
  }
  out += textHtml(source.slice(last));
  return `<div class="tr-body" dir="auto">${out}</div>`;
}

/**
 * Turns a rich text into safe HTML. `requested` is the format the model asked for, if any;
 * otherwise the format is detected. Plain text is returned escaped, with line breaks kept.
 */
export async function renderRich(source: string, requested?: unknown): Promise<RichRender> {
  const text = normalizeRichSource(source);
  const format = resolveFormat(text, requested);
  if (format === 'plain') {
    return { format, html: `<div class="tr-body" dir="auto">${textHtml(text)}</div>` };
  }
  const katex = await loadKatex();
  if (format === 'markdown') {
    return { format, html: `<div class="tr-body tr-markdown" dir="auto">${markdownToHtml(text, katex, sanitizeRichHtml)}</div>` };
  }
  return { format, html: latexHtml(text, katex) };
}
