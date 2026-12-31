export type RichFormat = 'markdown' | 'latex' | 'plain';

export const RICH_FORMATS: readonly RichFormat[] = ['markdown', 'latex', 'plain'];

// Markdown markers that only mean something at the start of a line, or as an inline pair.
const MARKDOWN_SYNTAX = /(^|\n)[ \t]{0,3}(#{1,6}[ \t]|[-*+][ \t]|\d{1,3}[.)][ \t]|>[ \t]|```|\|[^\n]*\|[ \t]*(\n|$))|\*\*[^*\n]+\*\*|__[^_\n]+__|`[^`\n]+`|\]\([^)\s]+\)/;

// Math needs a delimiter: a bare "\frac" in ordinary text stays text.
// A closing dollar must follow a non-space character and not precede a digit, so "$5 and $10" is money, not math.
const MATH_DELIMITERS = /\$\$[\s\S]+?\$\$|\$(?!\s)(?!\d[\d.,]*(?:\s[^\\^_{}$\n]*)?\$)[^$\n]*?[^\s$\\]\$(?!\d)|\\\([\s\S]+?\\\)|\\\[[\s\S]+?\\\]/;

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ESCAPES[char] ?? char);
}

export function requestedFormat(value: unknown): RichFormat | undefined {
  return RICH_FORMATS.find((format) => format === value);
}

export function detectFormat(text: string): RichFormat {
  if (MARKDOWN_SYNTAX.test(text)) return 'markdown';
  if (MATH_DELIMITERS.test(text) || /^\s*\\ce\{[\s\S]*\}\s*$/.test(text)) return 'latex';
  return 'plain';
}

/** The format a text is shown in: the one the model asked for, else detected from the text. */
export function resolveFormat(text: string, requested?: unknown): RichFormat {
  return requestedFormat(requested) ?? detectFormat(text);
}
