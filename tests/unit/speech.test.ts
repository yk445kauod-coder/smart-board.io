import { afterEach, describe, expect, it } from 'vitest';
import { pickArabicVoice, speak, stopSpeaking } from '../../src/ai/speech';

function voice(name: string, lang: string): SpeechSynthesisVoice {
  return { name, lang, default: false, localService: true, voiceURI: name } as SpeechSynthesisVoice;
}

describe('Arabic voice selection', () => {
  it('prefers a calm female Arabic voice over a deep default male voice', () => {
    const picked = pickArabicVoice([
      voice('Majed', 'ar-SA'),
      voice('Salma', 'ar-EG'),
      voice('Google العربية', 'ar-EG'),
    ]);
    expect(picked?.name).toBe('Salma');
  });

  it('falls back to an Egyptian Arabic voice when no named female voice exists', () => {
    const picked = pickArabicVoice([voice('Majed', 'ar-SA'), voice('Arabic', 'ar-EG')]);
    expect(picked?.lang).toBe('ar-EG');
  });
});

describe('browser speech fallback', () => {
  afterEach(() => {
    stopSpeaking();
    delete (globalThis as { window?: unknown }).window;
    delete (globalThis as { SpeechSynthesisUtterance?: unknown }).SpeechSynthesisUtterance;
  });

  it('speaks through the browser when the server TTS is unavailable', async () => {
    const spoken: string[] = [];
    class FakeUtterance {
      lang = '';
      rate = 1;
      voice: SpeechSynthesisVoice | null = null;
      onend: (() => void) | null = null;
      onerror: ((event: { error: string }) => void) | null = null;
      constructor(public text: string) {}
    }
    (globalThis as { SpeechSynthesisUtterance?: unknown }).SpeechSynthesisUtterance = FakeUtterance;
    (globalThis as { window?: unknown }).window = {
      speechSynthesis: {
        getVoices: () => [voice('Salma', 'ar-EG')],
        speak: (utterance: FakeUtterance) => {
          spoken.push(utterance.text);
          setTimeout(() => utterance.onend?.(), 0);
        },
        cancel: () => undefined,
      },
    };

    await new Promise<void>((resolve) => {
      speak('مرحباً', { onEnd: resolve });
    });
    expect(spoken).toEqual(['مرحباً']);
  });
});
