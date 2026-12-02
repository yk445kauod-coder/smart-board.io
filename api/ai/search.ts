import { isRetryableStatus } from '../../shared/errors';
import { isNetworkError, retry, TransientError } from '../../shared/retry';

export interface WikiSource {
  title: string;
  url: string;
  extract: string;
}

interface CacheEntry {
  expires: number;
  sources: WikiSource[];
}

const cache = new Map<string, CacheEntry>();
const TTL_MS = 5 * 60 * 1000;

const STOPWORDS = new Set([
  'اشرح', 'اشرحي', 'درس', 'درساً', 'عن', 'في', 'من', 'إلى', 'الى', 'على', 'مع',
  'لطلاب', 'للطلاب', 'طلاب', 'الصف', 'صف', 'الأول', 'الثاني', 'الثالث', 'الرابع',
  'الخامس', 'السادس', 'مدة', 'دقائق', 'دقيقة', 'كيف', 'ماذا', 'لماذا', 'هو', 'هي',
  'أن', 'ان', 'و', 'ثم', 'باستخدام', 'please', 'explain', 'about', 'for', 'the',
  'a', 'an', 'students', 'student', 'grade', 'minutes', 'minute',
]);

function keywords(q: string): string {
  const words = q.split(/\s+/).map((word) => word.replace(/[.,،:;!?()]/g, '')).filter(Boolean);
  const kept = words.filter((word) => !STOPWORDS.has(word.toLowerCase()) && !/^\d+$/.test(word));
  return (kept.length >= 1 ? kept : words).slice(0, 5).join(' ');
}

function cleanExtract(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value.replace(/\s+/g, ' ').trim().slice(0, 1200);
}

/**
 * Wikipedia search + intro extracts. Free, no key, attribution kept in the
 * returned title/url. Language is allow-listed to avoid SSRF via host names.
 */
async function queryWikipedia(
  q: string,
  lang: 'ar' | 'en',
  fetchImpl: typeof fetch,
): Promise<WikiSource[]> {
  const host = lang === 'en' ? 'en.wikipedia.org' : 'ar.wikipedia.org';
  const params = new URLSearchParams({
    action: 'query',
    generator: 'search',
    gsrsearch: q,
    gsrlimit: '3',
    prop: 'extracts',
    exintro: '1',
    explaintext: '1',
    redirects: '1',
    format: 'json',
    origin: '*',
  });
  const response = await retry(async () => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8_000);
    try {
      const res = await fetchImpl(`https://${host}/w/api.php?${params.toString()}`, {
        headers: {
          accept: 'application/json',
          'user-agent': 'SmartBoardAI/1.0 (educational whiteboard; contact: support@smartboard.local)',
        },
        signal: controller.signal,
      });
      if (isRetryableStatus(res.status)) throw new TransientError(`Wikipedia HTTP ${res.status}`, res.status);
      return res;
    } finally {
      clearTimeout(timeout);
    }
  }, {
    attempts: 2,
    baseDelayMs: 150,
    shouldRetry: (error) => error instanceof TransientError || isNetworkError(error),
  });
  if (!response.ok) throw new Error(`Wikipedia HTTP ${response.status}`);
  const payload = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  const queryData = payload.query;
  if (!queryData || typeof queryData !== 'object') return [];
  const pages = (queryData as Record<string, unknown>).pages;
  if (!pages || typeof pages !== 'object') return [];

  return Object.values(pages as Record<string, unknown>)
    .map((raw) => {
      const page = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
      const pageId = typeof page.pageid === 'number' ? page.pageid : null;
      const title = typeof page.title === 'string' ? page.title : '';
      const extract = cleanExtract(page.extract);
      if (!title || !pageId) return null;
      return {
        title,
        url: `https://${host}/?curid=${pageId}`,
        extract,
        index: typeof page.index === 'number' ? page.index : 99,
      };
    })
    .filter((source): source is WikiSource & { index: number } => source !== null)
    .sort((a, b) => a.index - b.index)
    .map(({ title, url, extract }) => ({ title, url, extract }));
}

/**
 * Wikipedia search + intro extracts. Free, no key, attribution kept in the
 * returned title/url. Language is allow-listed to avoid SSRF via host names.
 * Long lesson prompts are retried with a short keyword query.
 */
export async function searchWikipedia(
  query: string,
  lang: 'ar' | 'en' = 'ar',
  fetchImpl: typeof fetch = fetch,
): Promise<WikiSource[]> {
  const q = query.trim().slice(0, 200);
  if (q.length < 2) return [];
  const key = `${lang}:${q.toLowerCase()}`;
  const cached = cache.get(key);
  if (cached && cached.expires > Date.now()) return cached.sources;

  const words = q.split(/\s+/).filter(Boolean);
  const topic = keywords(q);
  const candidates = [...new Set([topic, q, words.slice(0, 4).join(' '), words.slice(0, 2).join(' ')])]
    .filter((candidate) => candidate.length >= 2);

  let sources: WikiSource[] = [];
  let lastError: unknown;
  for (const candidate of candidates) {
    try {
      sources = await queryWikipedia(candidate, lang, fetchImpl);
    } catch (error) {
      lastError = error;
      continue;
    }
    if (sources.length > 0) break;
  }
  if (sources.length === 0 && lastError) throw lastError;

  if (cache.size > 100) cache.clear();
  cache.set(key, { expires: Date.now() + TTL_MS, sources });
  return sources;
}
