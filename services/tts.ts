import { getSpeechAudioData } from './geminiService';
import { Language } from '../types';

interface SpeechTask {
  text: string;
  language: Language;
}

let speechQueue: SpeechTask[] = [];
let isProcessing = false;
type TtsMode = 'gemini' | 'browser' | 'off';
let ttsMode: TtsMode = 'gemini';

export const setTtsMode = (mode: TtsMode) => {
  ttsMode = mode === 'off' ? 'off' : 'gemini';
  if (ttsMode === 'off') cancelSpeech();
};

let audioContext: AudioContext | null = null;
let currentSource: AudioBufferSourceNode | null = null;
let currentAudio: HTMLAudioElement | null = null;

const getAudioContext = () => {
  if (!audioContext || audioContext.state === 'closed') {
    audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
  }
  return audioContext;
};

const stopCurrentAudio = () => {
  if (currentSource) {
    try { currentSource.stop(); } catch { /* already stopped */ }
    currentSource = null;
  }
  if (currentAudio) {
    try { currentAudio.pause(); currentAudio.currentTime = 0; } catch { /* ignore */ }
    currentAudio = null;
  }
};

export const cancelSpeech = () => {
  speechQueue = [];
  isProcessing = false;
  stopCurrentAudio();
};

const playBase64 = (base64Data: string, mimeType?: string): Promise<void> => new Promise((resolve, reject) => {
  const ctx = getAudioContext();
  const rawBytes = Uint8Array.from(atob(base64Data), (char) => char.charCodeAt(0));
  ctx.decodeAudioData(rawBytes.buffer.slice(0), (buffer) => {
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    source.onended = () => { currentSource = null; resolve(); };
    currentSource = source;
    source.start(0);
  }, () => {
    try {
      const pcm16 = new Int16Array(rawBytes.buffer);
      const rate = Number((mimeType ?? '').match(/rate=(\d+)/)?.[1] ?? 24000);
      const buffer = ctx.createBuffer(1, pcm16.length, rate);
      const channel = buffer.getChannelData(0);
      for (let i = 0; i < pcm16.length; i += 1) channel[i] = pcm16[i] / 32768;
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      source.onended = () => { currentSource = null; resolve(); };
      currentSource = source;
      source.start(0);
    } catch (error) {
      reject(error);
    }
  });
});

const processQueue = async () => {
  if (isProcessing || speechQueue.length === 0) return;
  isProcessing = true;
  const task = speechQueue[0];
  try {
    if (ttsMode !== 'off' && task) {
      const audio = await getSpeechAudioData(task.text, task.language);
      if (audio) await playBase64(audio);
    }
  } catch (error) {
    console.warn('[tts] playback failed', error instanceof Error ? error.message : 'unknown');
  } finally {
    if (speechQueue[0] === task) speechQueue.shift();
    isProcessing = false;
    if (speechQueue.length > 0) void processQueue();
  }
};

const emojiRegex = /[\u{1F600}-\u{1F64F}\u{1F300}-\u{1F5FF}\u{1F680}-\u{1F6FF}\u{1F1E0}-\u{1F1FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{1F900}-\u{1F9FF}\u{1F018}-\u{1F270}\u{238C}\u{2B06}\u{2197}]/gu;

export const speakText = (text: string, language: Language, isMuted: boolean) => {
  if (isMuted || typeof window === 'undefined') return;
  const cleanText = text.replace(emojiRegex, '').trim();
  if (!cleanText) return;
  speechQueue.push({ text: cleanText, language });
  void processQueue();
};
