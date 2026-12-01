export interface SpeakOptions {
  lang?: string;
  rate?: number;
  /** Set false to queue behind the current utterance instead of cancelling it. */
  interrupt?: boolean;
  onEnd?: () => void;
}

/** Browser TTS behind a tiny interface; no keys, no network. */
export function speak(text: string, options: SpeakOptions = {}): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return false;
  const clean = text.trim();
  if (!clean) return false;
  const synth = window.speechSynthesis;
  if (options.interrupt !== false) synth.cancel();
  const utterance = new SpeechSynthesisUtterance(clean);
  utterance.lang = options.lang ?? 'ar-SA';
  utterance.rate = options.rate ?? 0.95;
  const voice = synth.getVoices().find((item) => item.lang.toLowerCase().startsWith('ar'));
  if (voice) utterance.voice = voice;
  if (options.onEnd) utterance.onend = () => options.onEnd?.();
  synth.speak(utterance);
  return true;
}

export function stopSpeaking(): void {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel();
}
