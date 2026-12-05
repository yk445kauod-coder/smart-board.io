import { describe, expect, it } from 'vitest';
import { pickArabicVoice } from '../../src/ai/speech';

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
