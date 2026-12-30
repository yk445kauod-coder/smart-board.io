import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { speak, stopSpeaking } from '../../src/ai/speech';

afterEach(() => {
  stopSpeaking();
  vi.unstubAllGlobals();
});

describe('teacher voice policy (AGENTS.md: no Web Speech API)', () => {
  it('speech module never references the browser speech APIs', () => {
    const source = readFileSync(new URL('../../src/ai/speech.ts', import.meta.url), 'utf8');
    expect(source).not.toMatch(/speechSynthesis|SpeechSynthesisUtterance|SpeechRecognition|webkitSpeech/);
  });

  it('sends speech to the server TTS route and never calls the browser voice', async () => {
    const synthSpeak = vi.fn();
    vi.stubGlobal('speechSynthesis', { speak: synthSpeak, cancel: vi.fn(), getVoices: () => [] });
    const fetchMock = vi.fn().mockResolvedValue(new Response('{}', { status: 503 }));
    vi.stubGlobal('fetch', fetchMock);

    await new Promise<void>((resolve) => {
      speak('مرحباً', { onEnd: resolve });
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/tts');
    expect(synthSpeak).not.toHaveBeenCalled();
  });

  it('skips a failed line without falling back to a browser voice', async () => {
    const synthSpeak = vi.fn();
    vi.stubGlobal('speechSynthesis', { speak: synthSpeak, cancel: vi.fn(), getVoices: () => [] });
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('network')));

    await new Promise<void>((resolve) => {
      speak('سطر', { onEnd: resolve });
    });
    expect(synthSpeak).not.toHaveBeenCalled();
  });
});
