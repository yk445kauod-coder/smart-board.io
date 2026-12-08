import { apiFetch } from '../app/api';

export interface WhisperRecorder {
  readonly supported: boolean;
  start(): Promise<boolean>;
  stop(): Promise<string>;
  cancel(): void;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      resolve(result.slice(result.indexOf(',') + 1));
    };
    reader.onerror = () => reject(new Error('audio read failed'));
    reader.readAsDataURL(blob);
  });
}

function preferredMimeType(): string | undefined {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') return undefined;
  return ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4']
    .find((type) => MediaRecorder.isTypeSupported(type));
}

/** Records a short voice prompt and sends it to Workers AI Whisper. */
export function createWhisperRecorder(orgId: string, token: string | null, language: 'ar' | 'en' = 'ar'): WhisperRecorder {
  const supported = typeof navigator !== 'undefined'
    && typeof navigator.mediaDevices?.getUserMedia === 'function'
    && typeof MediaRecorder !== 'undefined';
  let stream: MediaStream | null = null;
  let recorder: MediaRecorder | null = null;
  let chunks: Blob[] = [];

  const release = () => {
    stream?.getTracks().forEach((track) => track.stop());
    stream = null;
    recorder = null;
  };

  const start = async (): Promise<boolean> => {
    if (!supported) return false;
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const mimeType = preferredMimeType();
    recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
    chunks = [];
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunks.push(event.data);
    };
    recorder.start();
    return true;
  };

  const stop = async (): Promise<string> => {
    if (!recorder || recorder.state === 'inactive') {
      release();
      return '';
    }
    const active = recorder;
    const stopped = new Promise<void>((resolve) => {
      active.onstop = () => resolve();
    });
    active.stop();
    await stopped;
    const blob = new Blob(chunks, { type: active.mimeType || 'audio/webm' });
    release();
    if (blob.size === 0) return '';
    const audio = await blobToBase64(blob);
    const result = await apiFetch<{ text: string }>(`/api/orgs/${orgId}/ai/transcribe`, {
      method: 'POST',
      token,
      body: { audio, language },
      timeoutMs: 120_000,
    });
    return result.text;
  };

  const cancel = () => {
    if (recorder && recorder.state !== 'inactive') recorder.stop();
    release();
  };

  return { supported, start, stop, cancel };
}
