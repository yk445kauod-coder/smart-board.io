export interface TtsRequest {
  text: string;
  lang?: string;
  signal?: AbortSignal;
}

export interface TtsProvider {
  id: string;
  label: string;
  synthesize(request: TtsRequest): Promise<Blob>;
}

export const TEXT_TO_SPEECH_ENDPOINT = 'https://www.texttospeechh.com/api/generate';
export const TEXT_TO_SPEECH_STATUS_ENDPOINT = 'https://www.texttospeechh.com/api/status';

let proxyConfig: { url: string; token: string } | null = null;

/** The app configures this when an authenticated org is open. */
export function configureTtsProxy(config: { url: string; token: string } | null): void {
  proxyConfig = config;
}

export function ttsVoice(lang = 'ar'): string {
  // Salma is a softer Egyptian Arabic female voice; Zariyah/Shakir can sound
  // unusually deep on phones and made the lesson narration feel alarming.
  return lang.toLowerCase().startsWith('en') ? 'en-US-JennyNeural' : 'ar-EG-SalmaNeural';
}

export function dataUriToBlob(uri: string): Blob | null {
  const match = /^data:([^;,]+)?(;base64)?,(.*)$/s.exec(uri);
  if (!match) return null;
  const mime = match[1] || 'audio/mpeg';
  const encoded = match[3] ?? '';
  try {
    const binary = match[2] ? atob(encoded) : decodeURIComponent(encoded);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
    return new Blob([bytes], { type: mime });
  } catch {
    return null;
  }
}

export function parseTtsPayload(payload: unknown): { audio: Blob | null; jobId: string | null } {
  if (!payload || typeof payload !== 'object') return { audio: null, jobId: null };
  const record = payload as Record<string, unknown>;
  const uri = typeof record.audioDataUri === 'string'
    ? record.audioDataUri
    : typeof record.audio === 'string' && record.audio.startsWith('data:')
      ? record.audio
      : null;
  const audio = uri ? dataUriToBlob(uri) : null;
  const jobId = typeof record.jobId === 'string' && record.jobId ? record.jobId : null;
  return { audio, jobId };
}

async function ttsFetch(url: string, init: RequestInit, signal?: AbortSignal): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12_000);
  const forward = () => controller.abort();
  if (signal?.aborted) controller.abort();
  else signal?.addEventListener('abort', forward, { once: true });
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', forward);
  }
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('aborted', 'AbortError'));
      return;
    }
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => {
      clearTimeout(timer);
      reject(new DOMException('aborted', 'AbortError'));
    }, { once: true });
  });
}

/**
 * Keyless TTS used as the first voice. TextToSpeechH publishes commercial rights
 * for generated MP3s and no account is required; it is an unofficial endpoint,
 * so callers must fall back to the browser voice on any failure.
 */
export const keylessTts: TtsProvider = {
  id: 'texttospeechh',
  label: 'TextToSpeechH keyless (Arabic/English)',
  async synthesize({ text, lang = 'ar', signal }: TtsRequest): Promise<Blob> {
    const clean = text.trim();
    if (!clean) throw new Error('empty text');
    if (proxyConfig) {
      const proxied = await ttsFetch(proxyConfig.url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${proxyConfig.token}` },
        body: JSON.stringify({ text: clean, lang: lang.toLowerCase().startsWith('en') ? 'en' : 'ar' }),
        signal,
      });
      if (!proxied.ok) throw new Error(`tts proxy HTTP ${proxied.status}`);
      return proxied.blob();
    }
    const response = await ttsFetch(TEXT_TO_SPEECH_ENDPOINT, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        text: clean,
        voice: ttsVoice(lang),
        rate: '-5%',
        pitch: '+5Hz',
        style: 'neutral',
      }),
      signal,
    });
    if (!response.ok) throw new Error(`tts HTTP ${response.status}`);
    const payload = await response.json();
    const parsed = parseTtsPayload(payload);
    if (parsed.audio) return parsed.audio;
    if (!parsed.jobId) throw new Error('tts returned no audio');

    for (let attempt = 0; attempt < 60; attempt += 1) {
      const status = await ttsFetch(
        `${TEXT_TO_SPEECH_STATUS_ENDPOINT}?jobId=${encodeURIComponent(parsed.jobId)}&download=true`,
        {},
        signal,
      );
      const type = status.headers.get('content-type') ?? '';
      if (status.ok && type.startsWith('audio/')) return status.blob();
      if (status.ok && type.includes('application/json')) {
        const result = await status.json();
        const ready = parseTtsPayload(result);
        if (ready.audio) return ready.audio;
        if (result && typeof result === 'object' && (result as Record<string, unknown>).state === 'FAILED') {
          throw new Error('tts job failed');
        }
      }
      await sleep(700, signal);
    }
    throw new Error('tts timed out');
  },
};
