/**
 * Teacher voice. AGENTS.md forbids the browser's built-in Web Speech API in
 * both directions (text-to-speech and speech-to-text), so all speech goes through the same-origin Gemini TTS
 * route (`/api/tts`). There is no browser-voice fallback: if the route fails,
 * the line is skipped and the lesson continues with text.
 */
export interface SpeakOptions {
  lang?: string;
  rate?: number;
  /** Set false to queue behind the current utterance instead of cancelling it. */
  interrupt?: boolean;
  onEnd?: () => void;
}

interface QueueItem {
  text: string;
  options: SpeakOptions;
}

let queue: QueueItem[] = [];
let playing = false;
let generation = 0;
let audioContext: AudioContext | null = null;
let currentSource: AudioBufferSourceNode | null = null;

const getAudioContext = (): AudioContext => {
  if (!audioContext || audioContext.state === 'closed') {
    const webkit = (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    audioContext = new (window.AudioContext ?? webkit)();
  }
  return audioContext;
};

const playBase64 = (base64Data: string, mimeType?: string): Promise<void> => new Promise((resolve, reject) => {
  const ctx = getAudioContext();
  const bytes = Uint8Array.from(atob(base64Data), (char) => char.charCodeAt(0));
  ctx.decodeAudioData(bytes.buffer.slice(0), (buffer) => {
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    source.onended = () => { currentSource = null; resolve(); };
    currentSource = source;
    source.start(0);
  }, () => {
    try {
      const pcm = new Int16Array(bytes.buffer);
      const rate = Number((mimeType ?? '').match(/rate=(\d+)/)?.[1] ?? 24000);
      const buffer = ctx.createBuffer(1, pcm.length, rate);
      const channel = buffer.getChannelData(0);
      for (let index = 0; index < pcm.length; index += 1) channel[index] = (pcm[index] ?? 0) / 32768;
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      source.onended = () => { currentSource = null; resolve(); };
      currentSource = source;
      source.start(0);
    } catch (error) {
      reject(error);
    }
  });
});

async function geminiSpeak(text: string, options: SpeakOptions): Promise<void> {
  const response = await fetch('/api/tts', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ text, language: options.lang ?? 'ar' }),
  });
  if (!response.ok) throw new Error(`tts HTTP ${response.status}`);
  const payload = await response.json() as { audioData?: string; mimeType?: string };
  if (!payload.audioData) throw new Error('tts returned no audio');
  await playBase64(payload.audioData, payload.mimeType);
}

async function playNext(): Promise<void> {
  if (playing) return;
  playing = true;
  const token = generation;
  try {
    while (queue.length > 0 && token === generation) {
      const item = queue.shift();
      if (!item) break;
      await geminiSpeak(item.text, item.options).catch(() => undefined);
      if (token === generation) item.options.onEnd?.();
    }
  } finally {
    if (token === generation) playing = false;
  }
}

/** Speaks through the server TTS route. Returns false when there is nothing to say. */
export function speak(text: string, options: SpeakOptions = {}): boolean {
  const clean = text.trim();
  if (!clean) return false;
  if (options.interrupt !== false) stopSpeaking();
  queue.push({ text: clean, options });
  void playNext();
  return true;
}

export function stopSpeaking(): void {
  generation += 1;
  queue = [];
  if (currentSource) {
    try { currentSource.stop(); } catch { /* already stopped */ }
    currentSource = null;
  }
  playing = false;
}
