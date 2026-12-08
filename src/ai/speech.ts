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
let currentUtterance: SpeechSynthesisUtterance | null = null;

const ARABIC_VOICE_PRIORITY = [
  'salma', 'zariyah', 'hala', 'amina', 'laila', 'layla', 'sana', 'yasmin',
  'هدى', 'هالة', 'سلمى', 'أمينة', 'ليلى', 'سناء', 'ياسمين',
];
const MALE_VOICE_NAMES = /maged|majed|shakir|naayf|hazem|\bmale\b|رجل/i;

/** Kept as a pure selector for the Settings preview and browser fallback. */
export function pickArabicVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | undefined {
  const arabic = voices.filter((voice) => voice.lang.toLowerCase().startsWith('ar'));
  const female = arabic.find((voice) => {
    const name = voice.name.toLowerCase();
    return !MALE_VOICE_NAMES.test(name) && ARABIC_VOICE_PRIORITY.some((hint) => name.includes(hint));
  });
  const nonMale = arabic.filter((voice) => !MALE_VOICE_NAMES.test(voice.name));
  return female
    ?? nonMale.find((voice) => voice.lang.toLowerCase().startsWith('ar-eg'))
    ?? nonMale[0]
    ?? arabic[0];
}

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

/** Browser speech is the free fallback when the server TTS key is absent or fails. */
function browserSpeak(text: string, options: SpeakOptions): Promise<void> {
  if (typeof window === 'undefined' || !('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') {
    return Promise.reject(new Error('speech synthesis unavailable'));
  }
  return new Promise((resolve, reject) => {
    const synth = window.speechSynthesis;
    const utterance = new SpeechSynthesisUtterance(text);
    const voice = pickArabicVoice(synth.getVoices());
    if (voice) utterance.voice = voice;
    utterance.lang = voice?.lang ?? options.lang ?? 'ar-SA';
    utterance.rate = options.rate ?? 1;
    utterance.onend = () => {
      if (currentUtterance === utterance) currentUtterance = null;
      resolve();
    };
    utterance.onerror = (event) => {
      if (currentUtterance === utterance) currentUtterance = null;
      reject(new Error(event.error || 'speech synthesis failed'));
    };
    currentUtterance = utterance;
    synth.speak(utterance);
  });
}

async function playNext(): Promise<void> {
  if (playing) return;
  playing = true;
  const token = generation;
  try {
    while (queue.length > 0 && token === generation) {
      const item = queue.shift();
      if (!item) break;
      try {
        await browserSpeak(item.text, item.options);
      } catch {
        await geminiSpeak(item.text, item.options).catch(() => undefined);
      }
      if (token === generation) item.options.onEnd?.();
    }
  } finally {
    if (token === generation) playing = false;
  }
}

/** Gemini TTS through the same-origin proxy, with browser speech as the free fallback. */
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
  if (currentUtterance) {
    currentUtterance = null;
    try { window.speechSynthesis.cancel(); } catch { /* already stopped */ }
  }
  playing = false;
}
