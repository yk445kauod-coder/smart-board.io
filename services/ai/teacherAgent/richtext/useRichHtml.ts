import { useEffect, useState } from 'react';
import { resolveFormat } from './format';
import { normalizeRichSource } from './normalize';

const CACHE_LIMIT = 300;
const cache = new Map<string, string>();

/**
 * Sanitised HTML for a board text, or null when the text is plain (the caller keeps its own path) or not yet rendered.
 * Rendering loads KaTeX on first use; until then the caller shows its fallback.
 */
export function useRichHtml(source: string, requested?: unknown): string | null {
  const text = normalizeRichSource(source);
  const format = resolveFormat(text, requested);
  const key = `${format}\u0000${text}`;
  const [html, setHtml] = useState<string | null>(() => (format === 'plain' ? null : cache.get(key) ?? null));

  useEffect(() => {
    if (format === 'plain') {
      setHtml(null);
      return undefined;
    }
    const cached = cache.get(key);
    if (cached !== undefined) {
      setHtml(cached);
      return undefined;
    }
    let active = true;
    import('./render')
      .then(({ renderRich }) => renderRich(text, format))
      .then(({ html: rendered }) => {
        if (cache.size >= CACHE_LIMIT) cache.delete(cache.keys().next().value as string);
        cache.set(key, rendered);
        if (active) setHtml(rendered);
      })
      .catch(() => {
        if (active) setHtml(null);
      });
    return () => {
      active = false;
    };
  }, [format, key, text]);

  return format === 'plain' ? null : html;
}
