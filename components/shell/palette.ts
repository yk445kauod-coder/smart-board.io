/** Command palette actions and search. Pure functions, so they can be unit tested. */
export interface PaletteAction {
  id: string;
  label: string;
  hint?: string;
  shortcut?: string;
  keywords?: string;
  run: () => void;
}

/** Lower case, no Arabic diacritics or tatweel, and common letter variants folded together. */
export function normalizeSearch(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/[ً-ٰٟـ]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .toLowerCase()
    .trim();
}

/** Every word typed must appear in the label, hint or keywords. An empty query keeps everything. */
export function filterActions<T extends { label: string; hint?: string; keywords?: string }>(actions: T[], query: string): T[] {
  const tokens = normalizeSearch(query).split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return actions;
  return actions.filter((a) => {
    const haystack = normalizeSearch([a.label, a.hint ?? '', a.keywords ?? ''].join(' '));
    return tokens.every((t) => haystack.includes(t));
  });
}
