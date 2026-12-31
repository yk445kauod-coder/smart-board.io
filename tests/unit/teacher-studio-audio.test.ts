import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { StudioAudioQueue, pcm16ToWav, sampleRateOf, type AudioPlayer, type AudioDeps } from '../../services/ai/teacherAgent/studio/audio';

const script = [
  { speaker: 'student' as const, text: 'What is a cell?' },
  { speaker: 'teacher' as const, text: 'The basic unit of life.' },
  { speaker: 'student' as const, text: 'Why does it matter?' },
  { speaker: 'teacher' as const, text: 'Everything is made of cells.' },
];

function fakePlayers() {
  const made: Array<FakePlayer> = [];
  class FakePlayer implements AudioPlayer {
    rate = 1;
    ended: (() => void) | null = null;
    playing = false;
    released = false;
    constructor(public url: string) { made.push(this); }
    play() { this.playing = true; return Promise.resolve(); }
    pause() { this.playing = false; }
    setRate(r: number) { this.rate = r; }
    onEnded(cb: () => void) { this.ended = cb; }
    release() { this.released = true; }
    finish() { this.ended?.(); }
  }
  return { made, FakePlayer };
}

describe('studio audio queue', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('plays lines in order, one after another, and ends with done', async () => {
    const { made, FakePlayer } = fakePlayers();
    const synth = vi.fn(async (text: string) => `blob:${text.length}`);
    const deps: AudioDeps = { synthesize: synth, createPlayer: (url) => new FakePlayer(url), revoke: vi.fn() };
    const q = new StudioAudioQueue(script, deps, 'en');
    q.play();
    await vi.advanceTimersByTimeAsync(0);
    expect(q.snapshot().current).toBe(0);
    expect(made.at(-1)?.playing).toBe(true);

    made.at(-1)?.finish();
    await vi.advanceTimersByTimeAsync(0);
    expect(q.snapshot().current).toBe(1);

    made.at(-1)?.finish();
    await vi.advanceTimersByTimeAsync(0);
    expect(q.snapshot().current).toBe(2);
    expect(q.snapshot().done).toBe(false);

    made.at(-1)?.finish();
    await vi.advanceTimersByTimeAsync(0);
    expect(q.snapshot().current).toBe(3);
    expect(q.snapshot().done).toBe(false);

    made.at(-1)?.finish();
    await vi.advanceTimersByTimeAsync(0);
    expect(q.snapshot().done).toBe(true);
    expect(q.snapshot().playing).toBe(false);
  });

  it('prefetches the next line while the current one plays', async () => {
    const { FakePlayer } = fakePlayers();
    const synth = vi.fn(async (text: string) => `blob:${text}`);
    const q = new StudioAudioQueue(script, { synthesize: synth, createPlayer: (u) => new FakePlayer(u) }, 'en');
    q.play();
    await vi.advanceTimersByTimeAsync(0);
    expect(synth.mock.calls.map((c) => c[0])).toEqual([script[0].text, script[1].text]);
  });

  it('retries a failed line after a back-off, then succeeds', async () => {
    const { made, FakePlayer } = fakePlayers();
    let calls = 0;
    const synth = vi.fn(async (text: string) => {
      calls += 1;
      if (calls === 1) throw new Error('tts 502');
      return `blob:${text}`;
    });
    const q = new StudioAudioQueue(script, { synthesize: synth, createPlayer: (u) => new FakePlayer(u), retryBaseMs: 500 }, 'en');
    q.play();
    await vi.advanceTimersByTimeAsync(0);
    expect(q.snapshot().lines[0].status).toBe('loading');
    await vi.advanceTimersByTimeAsync(500);
    expect(q.snapshot().lines[0].status).toBe('ready');
    expect(made.at(-1)?.url).toBe(`blob:${script[0].text}`);
  });

  it('marks a line as error after its attempts run out, and retry() tries it again', async () => {
    const { FakePlayer } = fakePlayers();
    let fail = true;
    const synth = vi.fn(async (text: string) => {
      if (fail) throw new Error('tts 502');
      return `blob:${text}`;
    });
    const q = new StudioAudioQueue(script, { synthesize: synth, createPlayer: (u) => new FakePlayer(u), retryBaseMs: 100, maxAttempts: 2 }, 'en');
    q.play();
    await vi.advanceTimersByTimeAsync(1000);
    expect(q.snapshot().lines[0].status).toBe('error');
    expect(q.snapshot().playing).toBe(false);

    fail = false;
    q.retry(0);
    await vi.advanceTimersByTimeAsync(0);
    expect(q.snapshot().lines[0].status).toBe('ready');
  });

  it('times out a slow line and aborts its request', async () => {
    const { FakePlayer } = fakePlayers();
    let aborted = false;
    const synth = vi.fn((_text: string, _lang: string, signal: AbortSignal) => new Promise<string>((_, reject) => {
      signal.addEventListener('abort', () => { aborted = true; reject(new Error('aborted')); });
    }));
    const q = new StudioAudioQueue([script[0]], { synthesize: synth, createPlayer: (u) => new FakePlayer(u), lineTimeoutMs: 1000, maxAttempts: 1 }, 'en');
    q.play();
    await vi.advanceTimersByTimeAsync(1100);
    expect(aborted).toBe(true);
    expect(q.snapshot().lines[0].status).toBe('error');
  });

  it('pause keeps the position, and play resumes the same line', async () => {
    const { made, FakePlayer } = fakePlayers();
    const q = new StudioAudioQueue(script, { synthesize: async (t) => `blob:${t}`, createPlayer: (u) => new FakePlayer(u) }, 'en');
    q.play();
    await vi.advanceTimersByTimeAsync(0);
    q.pause();
    expect(q.snapshot().playing).toBe(false);
    expect(q.snapshot().current).toBe(0);
    q.play();
    await vi.advanceTimersByTimeAsync(0);
    expect(made.at(-1)?.playing).toBe(true);
    expect(q.snapshot().current).toBe(0);
  });

  it('skip moves to the next line and keeps playing when it was playing', async () => {
    const { made, FakePlayer } = fakePlayers();
    const q = new StudioAudioQueue(script, { synthesize: async (t) => `blob:${t}`, createPlayer: (u) => new FakePlayer(u) }, 'en');
    q.play();
    await vi.advanceTimersByTimeAsync(0);
    q.skip(1);
    await vi.advanceTimersByTimeAsync(0);
    expect(q.snapshot().current).toBe(1);
    expect(made.at(-1)?.url).toBe(`blob:${script[1].text}`);
    expect(made.at(-1)?.playing).toBe(true);
  });

  it('applies the chosen speed to the player', async () => {
    const { made, FakePlayer } = fakePlayers();
    const q = new StudioAudioQueue(script, { synthesize: async (t) => `blob:${t}`, createPlayer: (u) => new FakePlayer(u) }, 'en');
    q.play();
    await vi.advanceTimersByTimeAsync(0);
    q.setRate(1.5);
    expect(made.at(-1)?.rate).toBe(1.5);
    expect(q.snapshot().rate).toBe(1.5);
  });

  it('stops every timer and request on dispose', async () => {
    const { FakePlayer } = fakePlayers();
    const revoke = vi.fn();
    const q = new StudioAudioQueue(script, { synthesize: async (t) => `blob:${t}`, createPlayer: (u) => new FakePlayer(u), revoke }, 'en');
    q.play();
    await vi.advanceTimersByTimeAsync(0);
    q.dispose();
    expect(revoke).toHaveBeenCalled();
    q.play();
    expect(q.snapshot().playing).toBe(false);
  });
});

describe('PCM to WAV', () => {
  it('writes a 44-byte header with the sample rate from the mime type', () => {
    expect(sampleRateOf('audio/L16;codec=pcm;rate=24000')).toBe(24000);
    expect(sampleRateOf(undefined)).toBe(24000);
    const wav = pcm16ToWav(new Uint8Array([1, 2, 3, 4]), 24000);
    expect(wav.length).toBe(48);
    expect(String.fromCharCode(...wav.slice(0, 4))).toBe('RIFF');
    expect(String.fromCharCode(...wav.slice(8, 12))).toBe('WAVE');
    const view = new DataView(wav.buffer);
    expect(view.getUint32(24, true)).toBe(24000);
    expect(view.getUint32(40, true)).toBe(4);
  });
});
