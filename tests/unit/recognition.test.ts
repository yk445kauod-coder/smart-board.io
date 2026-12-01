import { describe, expect, it, vi } from 'vitest';
import {
  appendTranscript,
  createSpeechRecognizer,
  describeRecognitionError,
  type RecognitionConstructor,
  type RecognitionEvent,
  type RecognitionInstance,
} from '../../src/ai/recognition';

class FakeRecognition implements RecognitionInstance {
  lang = '';
  continuous = false;
  interimResults = false;
  onresult: ((event: RecognitionEvent) => void) | null = null;
  onerror: ((event: { error: string }) => void) | null = null;
  onend: (() => void) | null = null;
  started = false;
  stopped = false;

  start(): void { this.started = true; }
  stop(): void { this.stopped = true; this.onend?.(); }
  abort(): void { this.stopped = true; }
}

function fakeConstructor(): { ctor: RecognitionConstructor; getInstance: () => FakeRecognition } {
  let instance = new FakeRecognition();
  const ctor = function Fake() {
    instance = new FakeRecognition();
    return instance;
  } as unknown as RecognitionConstructor;
  return { ctor, getInstance: () => instance };
}

describe('browser speech recognition adapter', () => {
  it('reports unsupported when the browser has no API', () => {
    const recognizer = createSpeechRecognizer({ onFinal: () => undefined }, null);
    expect(recognizer.supported).toBe(false);
    expect(recognizer.start()).toBe(false);
  });

  it('starts, forwards final text and stops', () => {
    const { ctor, getInstance } = fakeConstructor();
    const final = vi.fn();
    const recognizer = createSpeechRecognizer({ onFinal: final }, ctor);
    expect(recognizer.start('ar-SA')).toBe(true);
    const instance = getInstance();
    expect(instance.started).toBe(true);
    expect(instance.lang).toBe('ar-SA');
    instance.onresult?.({ resultIndex: 0, results: [{ isFinal: true, 0: { transcript: 'اشرح دورة الماء' } }] });
    expect(final).toHaveBeenCalledWith('اشرح دورة الماء');
    recognizer.stop();
    expect(instance.stopped).toBe(true);
  });

  it('maps common errors to Arabic messages and appends transcripts', () => {
    expect(describeRecognitionError('not-allowed')).toContain('غير مسموح');
    expect(describeRecognitionError('aborted')).toBe('');
    expect(appendTranscript('', '  درس  ')).toBe('درس');
    expect(appendTranscript('درس', 'الماء')).toBe('درس الماء');
  });
});
