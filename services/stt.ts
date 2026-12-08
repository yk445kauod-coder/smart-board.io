import { Language } from '../types';

export interface STTController {
  supported: boolean;
  listening: boolean;
  start: (onFinal: (transcript: string) => void, onInterim?: (t: string) => void) => void;
  stop: () => void;
}

/**
 * STT is intentionally disabled until a Whisper (Workers AI) adapter exists.
 * The Web Speech API is not used in this product.
 */
export const createSTT = (_language: Language, _isMuted: boolean): STTController => ({
  supported: false,
  listening: false,
  start: () => undefined,
  stop: () => undefined,
});
