/**
 * Board text is shown as HTML so that bold and line breaks work. Only a few tags are
 * kept (bold, italic, underline, line break). Every other tag is dropped, and all text
 * is escaped, so a tag the model wrote can never show up as raw text or run as markup.
 */
const ALLOWED_TAGS = new Set(['b', 'strong', 'i', 'em', 'u', 'br']);
const TAG_RE = /<\s*(\/?)\s*([a-zA-Z][a-zA-Z0-9]*)\b[^<>]*>/g;

export const escapeHtmlText = (value: string): string => value
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#39;');

/** Safe HTML for a board text: allowed tags kept without attributes, everything else escaped or dropped. */
export function toSafeBoardHtml(value: unknown): string {
  const text = value === null || value === undefined ? '' : String(value);
  let out = '';
  let last = 0;
  for (const match of text.matchAll(TAG_RE)) {
    const index = match.index ?? 0;
    out += escapeHtmlText(text.slice(last, index));
    const name = match[2].toLowerCase();
    if (ALLOWED_TAGS.has(name)) {
      out += name === 'br' ? '<br />' : `<${match[1] ? '/' : ''}${name}>`;
    }
    last = index + match[0].length;
  }
  out += escapeHtmlText(text.slice(last));
  return out;
}
