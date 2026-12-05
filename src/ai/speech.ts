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

function browserSpeak(text: string, options: SpeakOptions): Promise<void> {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return Promise.resolve();
  return new Promise((resolve) => {
    const synth = window.speechSynthesis;
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = options.lang ?? 'ar-SA';
    utterance.rate = options.rate ?? 0.95;
    const voice = synth.getVoices().find((item) => item.lang.toLowerCase().startsWith('ar'));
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
      lang: item.options.lang,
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
