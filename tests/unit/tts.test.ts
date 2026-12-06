import { afterEach, describe, expect, it, vi } from 'vitest';
import { configureTtsProxy, dataUriToBlob, keylessTts, parseTtsPayload, TEXT_TO_SPEECH_ENDPOINT, ttsVoice } from '../../src/ai/tts';

afterEach(() => {
  configureTtsProxy(null);
  vi.unstubAllGlobals();
});

describe('keyless TTS provider', () => {
  it('picks an Arabic voice by default and an English voice for English', () => {
    expect(ttsVoice('ar-SA')).toBe('ar-EG-SalmaNeural');
    expect(ttsVoice('en-US')).toBe('en-US-JennyNeural');
  });

  it('decodes a base64 audio data URI into an MP3 blob', () => {
    const blob = dataUriToBlob('data:audio/mpeg;base64,SUQz');
    expect(blob).not.toBeNull();
    expect(blob?.type).toBe('audio/mpeg');
    expect(blob?.size).toBeGreaterThan(0);
  });

  it('reads both instant audio and queued job responses', () => {
    expect(parseTtsPayload({ audioDataUri: 'data:audio/mpeg;base64,SUQz' }).audio?.type).toBe('audio/mpeg');
    expect(parseTtsPayload({ jobId: 'job-1', state: 'QUEUED' }).jobId).toBe('job-1');
  });

  it('posts Arabic text and the Arabic voice to the keyless endpoint', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({
      state: 'COMPLETED',
      audioDataUri: 'data:audio/mpeg;base64,SUQz',
    }), { status: 200, headers: { 'content-type': 'application/json' } }));
    vi.stubGlobal('fetch', fetchMock);

    const audio = await keylessTts.synthesize({ text: 'مرحباً بالطلاب', lang: 'ar' });

    expect(audio.type).toBe('audio/mpeg');
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe(TEXT_TO_SPEECH_ENDPOINT);
    const body = JSON.parse(String(init?.body)) as { text: string; voice: string };
    expect(body.text).toBe('مرحباً بالطلاب');
    expect(body.voice).toBe('ar-EG-SalmaNeural');
  });
});

  it('uses the authenticated Worker proxy when configured', async () => {
    const fetchMock = vi.fn(async () => new Response(new Uint8Array([0x49, 0x44, 0x33]), {
      status: 200,
      headers: { 'content-type': 'audio/mpeg' },
    }));
    vi.stubGlobal('fetch', fetchMock);
    configureTtsProxy({ url: '/api/orgs/org-1/tts', token: 'session-token' });

    const audio = await keylessTts.synthesize({ text: 'مرحباً', lang: 'ar-EG' });

    expect(audio.type).toBe('audio/mpeg');
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('/api/orgs/org-1/tts');
    expect((init?.headers as Record<string, string>).authorization).toBe('Bearer session-token');
    expect(JSON.parse(String(init?.body))).toEqual({ text: 'مرحباً', lang: 'ar' });
  });
