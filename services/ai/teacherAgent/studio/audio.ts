/**
 * Audio overview: each script line is sent to the existing /api/tts route one at a
 * time (the route keeps the provider key on the server). The queue prefetches the
 * next line, retries a failed line with a short back-off, and keeps the position
 * when the member pauses, skips or changes speed. No browser speech is used.
 */

export type Speaker = 'teacher' | 'student';
export type LineStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface AudioLine {
  speaker: Speaker;
  text: string;
  status: LineStatus;
  attempts: number;
  url?: string;
}

export interface AudioPlayer {
  play(): Promise<void>;
  pause(): void;
  setRate(rate: number): void;
  onEnded(callback: () => void): void;
  release(): void;
}

export interface AudioDeps {
  /** Resolves to a playable object address for one line. Rejects on failure. */
  synthesize(text: string, language: string, signal: AbortSignal): Promise<string>;
  createPlayer(url: string): AudioPlayer;
  revoke?(url: string): void;
  lineTimeoutMs?: number;
  maxAttempts?: number;
  retryBaseMs?: number;
}

export interface AudioSnapshot {
  lines: AudioLine[];
  current: number;
  playing: boolean;
  rate: number;
  done: boolean;
}

export const AUDIO_RATES = [1, 1.25, 1.5] as const;
const LINE_TIMEOUT_MS = 20_000;
const MAX_ATTEMPTS = 2;
const RETRY_BASE_MS = 800;

export class StudioAudioQueue {
  private lines: AudioLine[];
  private current = 0;
  private playing = false;
  private done = false;
  private rate = 1;
  private player: AudioPlayer | null = null;
  private playerIndex = -1;
  private controllers = new Map<number, AbortController>();
  private timers = new Set<ReturnType<typeof setTimeout>>();
  private listeners = new Set<(snapshot: AudioSnapshot) => void>();
  private disposed = false;

  constructor(
    script: Array<{ speaker: Speaker; text: string }>,
    private readonly deps: AudioDeps,
    private readonly language: string,
  ) {
    this.lines = script.map((line) => ({ speaker: line.speaker, text: line.text, status: 'idle', attempts: 0 }));
  }

  subscribe(listener: (snapshot: AudioSnapshot) => void): () => void {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }

  snapshot(): AudioSnapshot {
    return {
      lines: this.lines.map((l) => ({ ...l })),
      current: this.current,
      playing: this.playing,
      rate: this.rate,
      done: this.done,
    };
  }

  play(): void {
    if (this.disposed || this.lines.length === 0) return;
    if (this.done) {
      this.done = false;
      this.current = 0;
    }
    this.playing = true;
    this.emit();
    this.startCurrent();
  }

  pause(): void {
    if (this.disposed) return;
    this.playing = false;
    this.player?.pause();
    this.emit();
  }

  /** Moves the position by delta lines (or to an absolute index with seek). Keeps playing if it was playing. */
  skip(delta: number): void {
    this.seek(this.current + delta);
  }

  seek(index: number): void {
    if (this.disposed) return;
    const target = Math.min(this.lines.length - 1, Math.max(0, Math.floor(index)));
    this.stopPlayer();
    this.current = target;
    this.done = false;
    this.emit();
    if (this.playing) this.startCurrent();
  }

  setRate(rate: number): void {
    this.rate = rate;
    this.player?.setRate(rate);
    this.emit();
  }

  /** Tries a failed line again from the start. */
  retry(index: number): void {
    const line = this.lines[index];
    if (!line || this.disposed || line.status !== 'error') return;
    line.attempts = 0;
    line.status = 'idle';
    void this.load(index);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.playing = false;
    this.stopPlayer();
    this.controllers.forEach((c) => c.abort());
    this.controllers.clear();
    this.timers.forEach((t) => clearTimeout(t));
    this.timers.clear();
    this.lines.forEach((line) => {
      if (line.url) this.deps.revoke?.(line.url);
    });
    this.listeners.clear();
  }

  private emit(): void {
    const snap = this.snapshot();
    this.listeners.forEach((listener) => listener(snap));
  }

  private stopPlayer(): void {
    if (this.player) {
      this.player.pause();
      this.player.release();
    }
    this.player = null;
    this.playerIndex = -1;
  }

  private startCurrent(): void {
    if (!this.playing || this.disposed) return;
    const index = this.current;
    const line = this.lines[index];
    if (!line) return;
    if (line.status === 'idle') {
      void this.load(index);
      return;
    }
    if (line.status === 'loading') return;
    if (line.status === 'error') {
      this.playing = false;
      this.emit();
      return;
    }
    if (!this.player || this.playerIndex !== index) {
      this.stopPlayer();
      this.player = this.deps.createPlayer(line.url as string);
      this.playerIndex = index;
      this.player.setRate(this.rate);
      this.player.onEnded(() => this.handleEnded(index));
    }
    this.prefetch(index + 1);
    this.player.play().catch(() => {
      // Playback blocked (for example by the browser). Stop instead of looping.
      if (this.disposed) return;
      this.playing = false;
      this.emit();
    });
    this.emit();
  }

  private handleEnded(index: number): void {
    if (this.disposed || index !== this.current || !this.playing) return;
    if (this.current + 1 < this.lines.length) {
      this.stopPlayer();
      this.current += 1;
      this.emit();
      this.startCurrent();
    } else {
      this.stopPlayer();
      this.playing = false;
      this.done = true;
      this.emit();
    }
  }

  private prefetch(index: number): void {
    const line = this.lines[index];
    if (line && line.status === 'idle') void this.load(index);
  }

  private wait(ms: number): Promise<void> {
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.timers.delete(timer);
        resolve();
      }, ms);
      this.timers.add(timer);
    });
  }

  private async load(index: number): Promise<void> {
    const line = this.lines[index];
    if (!line || this.disposed) return;
    if (line.status === 'ready' || line.status === 'loading') return;
    line.status = 'loading';
    this.emit();

    const maxAttempts = this.deps.maxAttempts ?? MAX_ATTEMPTS;
    const timeoutMs = this.deps.lineTimeoutMs ?? LINE_TIMEOUT_MS;
    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      if (this.disposed) return;
      line.attempts = attempt;
      const controller = new AbortController();
      this.controllers.set(index, controller);
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const url = await this.deps.synthesize(line.text, this.language, controller.signal);
        clearTimeout(timer);
        if (this.disposed) {
          this.deps.revoke?.(url);
          return;
        }
        line.url = url;
        line.status = 'ready';
        this.emit();
        if (index === this.current && this.playing) this.startCurrent();
        return;
      } catch {
        clearTimeout(timer);
        if (this.disposed) return;
        if (attempt < maxAttempts) {
          await this.wait((this.deps.retryBaseMs ?? RETRY_BASE_MS) * attempt);
        }
      }
    }
    if (this.disposed) return;
    line.status = 'error';
    if (index === this.current) this.playing = false;
    this.emit();
  }
}

const base64ToBytes = (data: string): Uint8Array => {
  const binary = atob(data);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
};

/** Raw 16-bit mono PCM to a WAV file, so an ordinary audio element can play it. */
export function pcm16ToWav(pcm: Uint8Array, sampleRate: number): Uint8Array {
  const out = new Uint8Array(44 + pcm.length);
  const view = new DataView(out.buffer);
  const writeText = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i += 1) view.setUint8(offset + i, text.charCodeAt(i));
  };
  writeText(0, 'RIFF');
  view.setUint32(4, 36 + pcm.length, true);
  writeText(8, 'WAVE');
  writeText(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeText(36, 'data');
  view.setUint32(40, pcm.length, true);
  out.set(pcm, 44);
  return out;
}

export function sampleRateOf(mimeType: string | undefined): number {
  const match = /rate=(\d+)/.exec(mimeType ?? '');
  return match ? Number(match[1]) : 24000;
}

/**
 * One line through the existing TTS route. The route returns base64 audio; raw
 * PCM is wrapped as WAV. Returns an object address the player can use.
 */
export async function synthesizeStudioLine(text: string, language: string, signal: AbortSignal): Promise<string> {
  const apiBase = (globalThis as { __SMARTBOARD_API_BASE__?: string }).__SMARTBOARD_API_BASE__ || '';
  const res = await fetch(`${apiBase}/api/tts`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ text, language }),
    signal,
  });
  if (!res.ok) throw new Error(`tts ${res.status}`);
  const payload = await res.json() as { audioData?: string; mimeType?: string };
  if (!payload.audioData) throw new Error('tts_empty');
  const bytes = base64ToBytes(payload.audioData);
  const mime = payload.mimeType ?? '';
  const blob = mime.toLowerCase().includes('l16')
    ? new Blob([pcm16ToWav(bytes, sampleRateOf(mime))], { type: 'audio/wav' })
    : new Blob([bytes], { type: mime || 'audio/mpeg' });
  return URL.createObjectURL(blob);
}
