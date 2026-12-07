import { keylessTts } from './tts';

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
let controller: AbortController | null = null;
let audio: HTMLAudioElement | null = null;
let audioUrl: string | null = null;

function clearAudio(): void {
  if (audio) {
    audio.onended = null;
    audio.onerror = null;
    audio.pause();
    audio = null;
  }
  if (audioUrl) {
    URL.revokeObjectURL(audioUrl);
    audioUrl = null;
  }
}

const ARABIC_VOICE_PRIORITY = [
  'salma', 'zariyah', 'hala', 'amina', 'laila', 'layla', 'sana', 'yasmin',
  'هدى', 'هالة', 'سلمى', 'أمينة', 'ليلى', 'سناء', 'ياسمين',
];
const MALE_VOICE_NAMES = /maged|majed|shakir|naayf|hazem|\bmale\b|رجل/i;

/** Pick a calm Arabic voice; phone defaults are often a deep male voice. */
export function pickArabicVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | undefined {
  const arabic = voices.filter((voice) => voice.lang.toLowerCase().startsWith('ar'));
  const female = arabic.find((voice) => {
    const name = voice.name.toLowerCase();
    return !MALE_VOICE_NAMES.test(name) && ARABIC_VOICE_PRIORITY.some((hint) => name.includes(hint));
  });
  return female
    ?? arabic.find((voice) => voice.lang.toLowerCase().startsWith('ar-eg') && !MALE_VOICE_NAMES.test(voice.name))
    ?? arabic.find((voice) => !MALE_VOICE_NAMES.test(voice.name))
    ?? arabic[0];
}

function loadVoices(synth: SpeechSynthesis): Promise<SpeechSynthesisVoice[]> {
  const current = synth.getVoices();
  if (current.length > 0) return Promise.resolve(current);
  return new Promise((resolve) => {
    const finish = () => {
      synth.removeEventListener('voiceschanged', finish);
      resolve(synth.getVoices());
    };
    synth.addEventListener('voiceschanged', finish, { once: true });
    setTimeout(finish, 800);
  });
}

async function browserSpeak(text: string, options: SpeakOptions): Promise<void> {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  const synth = window.speechSynthesis;
  const voices = await loadVoices(synth);
  await new Promise<void>((resolve) => {
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = options.lang ?? 'ar-EG';
    utterance.rate = options.rate ?? 0.92;
    utterance.pitch = 0.96;
    utterance.volume = 1;
    const voice = pickArabicVoice(voices);
    if (voice) utterance.voice = voice;
    utterance.onend = () => resolve();
    utterance.onerror = () => resolve();
    synth.speak(utterance);
  });
}

async function playRemote(item: QueueItem): Promise<boolean> {
  try {
    const blob = await keylessTts.synthesize({
      text: item.text,
      lang: item.options.lang ?? 'ar-EG',
      signal: controller?.signal,
    });
    if (controller?.signal.aborted) return true;
    audioUrl = URL.createObjectURL(blob);
    audio = new Audio(audioUrl);
    await new Promise<void>((resolve, reject) => {
      if (!audio) {
        resolve();
        return;
      }
      audio.onended = () => resolve();
      audio.onerror = () => reject(new Error('audio playback failed'));
      void audio.play().catch(reject);
    });
    clearAudio();
    return true;
  } catch {
    clearAudio();
    return false;
  }
}

async function playNext(): Promise<void> {
  if (playing) return;
  playing = true;
  controller = new AbortController();
  const token = generation;
  try {
    while (queue.length > 0 && token === generation) {
      const item = queue.shift();
      if (!item) break;
      const remote = await playRemote(item);
      if (token !== generation) break;
      if (!remote) await browserSpeak(item.text, item.options);
      if (token === generation) item.options.onEnd?.();
    }
  } finally {
    if (token === generation) {
      controller = null;
      playing = false;
    }
  }
}

/**
 * Speaks through the keyless Arabic/English TTS provider first and falls back
 * to the browser voice when the provider is unavailable. Calls are serialized
 * so lesson steps do not overlap.
 */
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
  controller?.abort();
  controller = null;
  clearAudio();
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel();
  playing = false;
}
