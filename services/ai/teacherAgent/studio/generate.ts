import { askApiChat, AI_REQUEST_TIMEOUT_MS } from '../../assistant';
import { sourcesBlock, sourceHash, hashText, type StudioChunk } from './sources';
import { STUDIO_SCHEMAS, parseStudioReply, knownIdsOf, type StudioData, type StudioKind } from './schemas';

/**
 * Runs one Studio generator: a compact prompt over the numbered passages, one
 * request to the existing AI route (with its own timeout), one retry on a bad or
 * failed reply, and an all-or-nothing validation at the end.
 */

export type StudioFailure = 'empty' | 'unreachable' | 'malformed' | 'cancelled';

export type StudioResult<K extends StudioKind> =
  | { ok: true; data: StudioData[K] }
  | { ok: false; reason: StudioFailure };

export interface AskArgs {
  system: string;
  user: string;
  language: string;
  signal: AbortSignal;
}

/** Returns the model's raw text, or null when the request failed. */
export type StudioAsk = (args: AskArgs) => Promise<string | null>;

export interface GenerateOptions {
  chunks: StudioChunk[];
  language: string;
  signal?: AbortSignal;
  ask?: StudioAsk;
  attempts?: number;
  retryDelayMs?: number;
}

const SHAPES: Record<StudioKind, string> = {
  summary: '{"title":"","short":"2-3 sentences","sections":[{"heading":"","text":"","cites":["S1"]}]}  (1-6 sections)',
  guide: '{"title":"","terms":[{"term":"","meaning":"","cites":["S1"]}],"questions":["..."]}  (3-12 terms, up to 5 review questions)',
  cards: '{"title":"","cards":[{"front":"question or term","back":"short answer","cites":["S1"]}]}  (3-15 cards)',
  quiz: '{"title":"","questions":[{"type":"mcq","question":"","options":["","","",""],"answer":0,"explanation":"","cites":["S1"]},{"type":"short","question":"","answer":"","explanation":"","cites":["S2"]}]}  (3-10 questions, mix mcq and short; answer for mcq is the index 0-3 of the right option)',
  audio: '{"title":"","lines":[{"speaker":"teacher","text":""},{"speaker":"student","text":""}]}  (4-14 short lines, the student asks, the teacher explains, each line under 40 words)',
  mindmap: '{"center":"","branches":[{"label":"","children":["",""]}]}  (2-8 branches, up to 4 children each, short labels)',
};

const TASKS: Record<StudioKind, string> = {
  summary: 'Summarize the sources: one short overview, then the main sections.',
  guide: 'Make a study guide: the key terms with plain meanings, then a few review questions.',
  cards: 'Make flashcards: one question or term on the front, a short answer on the back.',
  quiz: 'Make a quiz that checks understanding of the sources. Each explanation says why the answer is right.',
  audio: 'Write a short two-voice study conversation: the student asks what a learner would ask, the teacher answers from the sources.',
  mindmap: 'Make a mind map: one central idea and the main branches with their children.',
};

export function buildStudioPrompt(kind: StudioKind, chunks: StudioChunk[], language: string): { system: string; user: string } {
  const lang = language.toLowerCase().startsWith('ar') ? 'Arabic' : 'English';
  const system = [
    'You turn a teacher\'s sources into study material.',
    'Use only facts found in the numbered sources. Cite the source ids you used in "cites" (for example "S2").',
    `Reply with one JSON object only, no markdown and no commentary. Shape: ${SHAPES[kind]}`,
    `Write all text in ${lang}.`,
  ].join('\n');
  const user = `Sources:\n${sourcesBlock(chunks)}\n\nTask: ${TASKS[kind]}`;
  return { system, user };
}

/** Default transport: the existing AI route with its own 40 s timeout. */
export const askStudioViaRoute: StudioAsk = ({ system, user, language, signal }) =>
  askApiChat({
    mode: 'revision',
    prompt: user,
    language,
    subject: 'general',
    detail: 'brief',
  }, system, user, signal, AI_REQUEST_TIMEOUT_MS).then((res) => res?.text ?? null);

const delay = (ms: number, signal?: AbortSignal) => new Promise<void>((resolve, reject) => {
  if (signal?.aborted) {
    reject(new DOMException('cancelled', 'AbortError'));
    return;
  }
  const timer = setTimeout(() => {
    signal?.removeEventListener('abort', onAbort);
    resolve();
  }, ms);
  const onAbort = () => {
    clearTimeout(timer);
    reject(new DOMException('cancelled', 'AbortError'));
  };
  signal?.addEventListener('abort', onAbort, { once: true });
});

export async function generateStudio<K extends StudioKind>(kind: K, opts: GenerateOptions): Promise<StudioResult<K>> {
  if (opts.chunks.length === 0) return { ok: false, reason: 'empty' };
  const { system, user } = buildStudioPrompt(kind, opts.chunks, opts.language);
  const ask = opts.ask ?? askStudioViaRoute;
  const attempts = Math.max(1, opts.attempts ?? 2);
  const knownIds = knownIdsOf(opts.chunks);
  const signal = opts.signal ?? new AbortController().signal;
  let reason: StudioFailure = 'unreachable';

  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    if (signal.aborted) return { ok: false, reason: 'cancelled' };
    let text: string | null = null;
    try {
      text = await ask({ system, user, language: opts.language, signal });
    } catch (error) {
      if (signal.aborted || (error as Error).name === 'AbortError') return { ok: false, reason: 'cancelled' };
      text = null;
    }
    if (signal.aborted) return { ok: false, reason: 'cancelled' };
    if (!text) {
      reason = 'unreachable';
    } else {
      const parsed = parseStudioReply(kind, text, knownIds);
      if (parsed.ok) return { ok: true, data: parsed.data as StudioData[K] };
      reason = 'malformed';
    }
    if (attempt < attempts) {
      try {
        await delay(opts.retryDelayMs ?? 1000, signal);
      } catch {
        return { ok: false, reason: 'cancelled' };
      }
    }
  }
  return { ok: false, reason };
}

/** Cache key: the same kind, language and passages give the same output, so it is shown at once. */
export function studioCacheKey(kind: StudioKind, language: string, chunks: StudioChunk[]): string {
  return `sb-studio:v1:${kind}:${language.toLowerCase().startsWith('ar') ? 'ar' : 'en'}:${sourceHash(chunks)}`;
}

/** Stored outputs are checked again on read, so an old or damaged entry is simply ignored. */
export function readStudioCache<K extends StudioKind>(kind: K, key: string): StudioData[K] | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = STUDIO_SCHEMAS[kind].safeParse(JSON.parse(raw));
    return parsed.success ? (parsed.data as StudioData[K]) : null;
  } catch {
    return null;
  }
}

export function writeStudioCache(key: string, value: unknown): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage full or blocked: the output still shows, it just is not remembered.
  }
}

export { hashText };
