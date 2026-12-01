export interface PdfTextItem {
  str?: string;
  hasEOL?: boolean;
}

/** Joins pdf.js text items while preserving marked line breaks. */
export function joinTextItems(items: PdfTextItem[]): string {
  let text = '';
  for (const item of items) {
    text += item.str ?? '';
    if (item.hasEOL) text += '\n';
  }
  return text
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Keeps the model context bounded without cutting a surrogate pair. */
export function truncatePdfContext(text: string, max = 12000): string {
  const clean = text.trim();
  if (clean.length <= max) return clean;
  let sliced = clean.slice(0, max);
  const last = sliced.charCodeAt(sliced.length - 1);
  if (last >= 0xd800 && last <= 0xdbff) sliced = sliced.slice(0, -1);
  else if (last >= 0xdc00 && last <= 0xdfff) sliced = sliced.slice(0, -2);
  return sliced.trimEnd();
}
