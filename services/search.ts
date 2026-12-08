import type { SearchSource } from '../types';

const stripHtml = (value: string): string =>
  value.replace(/<[^>]+>/g, ' ').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

export async function searchWikipedia(query: string, language: string): Promise<SearchSource[]> {
  const clean = query.trim();
  if (clean.length < 2) return [];
  const lang = language.toLowerCase().startsWith('ar') ? 'ar' : 'en';
  const url = new URL(`https://${lang}.wikipedia.org/w/api.php`);
  url.search = new URLSearchParams({
    action: 'query',
    list: 'search',
    srsearch: clean.slice(0, 180),
    srlimit: '4',
    srprop: 'snippet',
    format: 'json',
    origin: '*',
    utf8: '1',
  }).toString();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 6000);
  try {
    const response = await fetch(url.toString(), { signal: controller.signal });
    if (!response.ok) return [];
    const data = await response.json() as {
      query?: { search?: Array<{ title?: string; snippet?: string }> };
    };
    return (data.query?.search ?? []).flatMap((item) => {
      const title = item.title?.trim();
      if (!title) return [];
      return [{
        title,
        url: `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`,
        snippet: stripHtml(item.snippet ?? '').slice(0, 700),
      }];
    });
  } catch {
    return [];
  } finally {
    clearTimeout(timeout);
  }
}
