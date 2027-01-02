/**
 * Client-side keyless fallback for the lesson builder.
 * Used only when the SmartBoard worker route gives no usable model reply (or the offline builder).
 * It calls the keyless Pollinations text endpoint. No key is read, stored or sent.
 */
export const KEYLESS_TIMEOUT_MS = 45_000;
export const KEYLESS_TEXT_ENDPOINT = 'https://text.pollinations.ai/openai/chat/completions';
export const KEYLESS_MODEL = 'openai-fast';
import { KEYLESS_LESSON_SYSTEM, KEYLESS_PLAIN_SYSTEM } from '../../services/ai/omnirouter/keylessPrompt';

const TEACHER_MARKER = 'طلب المدرس:';

/** Free keyless endpoints only see the teacher's request, never board or PDF context. */
export function promptOnly(user: string): string {
  const index = user.lastIndexOf(TEACHER_MARKER);
  return index < 0 ? user : user.slice(index);
}

export interface TimedSignal {
  signal: AbortSignal;
  cancel: () => void;
}

/** An AbortSignal that fires after timeoutMs or when the parent aborts, whichever is first. */
export function timedSignal(parent: AbortSignal | undefined, timeoutMs: number): TimedSignal {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const forward = () => controller.abort();
  if (parent?.aborted) controller.abort();
  else parent?.addEventListener('abort', forward, { once: true });
  return {
    signal: controller.signal,
    cancel: () => {
      clearTimeout(timer);
      parent?.removeEventListener('abort', forward);
    },
  };
}

export interface KeylessOptions {
  signal?: AbortSignal;
  plain?: boolean;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

export interface KeylessReply {
  text: string;
  provider: 'pollinations';
  model: string;
}

/**
 * One keyless call to the text endpoint. Returns null on any failure or timeout.
 * Rethrows only when the caller itself aborted.
 */
export async function askKeylessDirect(user: string, options: KeylessOptions = {}): Promise<KeylessReply | null> {
  const timed = timedSignal(options.signal, Math.min(options.timeoutMs ?? KEYLESS_TIMEOUT_MS, KEYLESS_TIMEOUT_MS));
  const doFetch = options.fetchImpl ?? fetch;
  try {
    const response = await doFetch(KEYLESS_TEXT_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: KEYLESS_MODEL,
        messages: [
          { role: 'system', content: options.plain ? KEYLESS_PLAIN_SYSTEM : KEYLESS_LESSON_SYSTEM },
          { role: 'user', content: promptOnly(user) },
        ],
        temperature: 0.4,
        max_tokens: 3000,
      }),
      signal: timed.signal,
    });
    if (!response.ok) return null;
    const payload = (await response.json()) as { choices?: Array<{ message?: { content?: unknown } }> };
    const content = payload.choices?.[0]?.message?.content;
    const text = typeof content === 'string' ? content.trim() : '';
    return text ? { text, provider: 'pollinations', model: KEYLESS_MODEL } : null;
  } catch (error) {
    if ((error as Error).name === 'AbortError' && options.signal?.aborted) throw error;
    return null;
  } finally {
    timed.cancel();
  }
}
