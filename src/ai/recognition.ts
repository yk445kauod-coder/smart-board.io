export interface RecognitionAlternative {
  transcript: string;
}

export interface RecognitionResult {
  isFinal: boolean;
  0: RecognitionAlternative;
}

export interface RecognitionEvent {
  resultIndex: number;
  results: ArrayLike<RecognitionResult>;
}

export interface RecognitionErrorEvent {
  error: string;
  message?: string;
}

export interface RecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: RecognitionEvent) => void) | null;
  onerror: ((event: RecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

export type RecognitionConstructor = new () => RecognitionInstance;

export interface RecognitionHandlers {
  onFinal: (text: string) => void;
  onInterim?: (text: string) => void;
  onError?: (message: string) => void;
  onEnd?: () => void;
}

export interface SpeechRecognizer {
  readonly supported: boolean;
  start(lang?: string): boolean;
  stop(): void;
}

export function resolveRecognitionConstructor(): RecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const scope = window as unknown as {
    SpeechRecognition?: RecognitionConstructor;
    webkitSpeechRecognition?: RecognitionConstructor;
  };
  return scope.SpeechRecognition ?? scope.webkitSpeechRecognition ?? null;
}

export function describeRecognitionError(code: string): string {
  switch (code) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'الميكروفون غير مسموح. اسمح به من إعدادات المتصفح ثم حاول مرة أخرى.';
    case 'audio-capture':
      return 'لم يُعثر على ميكروفون متاح.';
    case 'no-speech':
      return 'لم أسمع كلاماً. اضغط الاستماع وحاول مرة أخرى.';
    case 'network':
      return 'تعذّر الوصول لخدمة التعرف على الكلام.';
    case 'aborted':
      return '';
    default:
      return 'تعذّر التعرف على الكلام.';
  }
}

export function appendTranscript(existing: string, addition: string): string {
  const next = addition.trim();
  if (!next) return existing;
  const current = existing.trim();
  return current ? `${current} ${next}` : next;
}

/**
 * Browser Web Speech API behind a small interface. The API is optional and
 * implementation-specific, so callers must handle `supported === false`.
 */
export function createSpeechRecognizer(
  handlers: RecognitionHandlers,
  Constructor: RecognitionConstructor | null = resolveRecognitionConstructor(),
): SpeechRecognizer {
  if (!Constructor) {
    return { supported: false, start: () => false, stop: () => undefined };
  }

  let recognition: RecognitionInstance | null = null;
  let listening = false;

  const start = (lang = 'ar-SA'): boolean => {
    if (listening) return false;
    try {
      recognition = new Constructor();
      recognition.lang = lang;
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.onresult = (event) => {
        let finalText = '';
        let interimText = '';
        for (let index = event.resultIndex; index < event.results.length; index += 1) {
          const result = event.results[index];
          if (!result) continue;
          const text = result[0]?.transcript ?? '';
          if (result.isFinal) finalText += text;
          else interimText += text;
        }
        if (interimText.trim()) handlers.onInterim?.(interimText.trim());
        if (finalText.trim()) handlers.onFinal(finalText.trim());
      };
      recognition.onerror = (event) => {
        listening = false;
        const message = describeRecognitionError(event.error);
        if (message) handlers.onError?.(message);
      };
      recognition.onend = () => {
        listening = false;
        handlers.onEnd?.();
      };
      recognition.start();
      listening = true;
      return true;
    } catch {
      listening = false;
      handlers.onError?.('تعذّر تشغيل الميكروفون.');
      return false;
    }
  };

  const stop = (): void => {
    if (!recognition || !listening) return;
    listening = false;
    try {
      recognition.stop();
    } catch {
      recognition.abort();
    }
  };

  return { supported: true, start, stop };
}
