import type { BoardCommand } from '../../shared/board/model';
import { ApiError } from '../app/api';
import type { LessonScript, LessonStep } from '../../shared/ai/protocol';

export interface LessonDone {
  script: LessonScript;
  provider: string;
  model: string;
  latencyMs: number;
}

interface StreamOptions {
  orgId: string;
  token: string;
  body: Record<string, unknown>;
  signal: AbortSignal;
  onStep: (step: LessonStep, commands: BoardCommand[], index: number) => void;
  onDone: (done: LessonDone) => void;
}

interface StepEvent {
  index: number;
  step: LessonStep;
  commands: BoardCommand[];
}

function apiBase(): string {
  return (import.meta.env.VITE_API_BASE as string | undefined) ?? '';
}

/** Longest silence allowed between server events before the lesson is treated as stalled. */
export const LESSON_IDLE_TIMEOUT_MS = 90_000;

/**
 * POST a lesson request and parse the server's SSE step stream.
 * The stream has no overall time limit (long lessons are fine), but it aborts
 * when the server goes silent for LESSON_IDLE_TIMEOUT_MS, so the panel never
 * waits forever on a stalled connection.
 */
export async function streamLesson(options: StreamOptions): Promise<void> {
  const controller = new AbortController();
  const onCallerAbort = () => controller.abort();
  if (options.signal.aborted) controller.abort();
  else options.signal.addEventListener('abort', onCallerAbort, { once: true });

  let timedOut = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const touch = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, LESSON_IDLE_TIMEOUT_MS);
  };

  touch();
  try {
    await readLessonStream(options, controller.signal, touch);
  } catch (error) {
    if (timedOut && !options.signal.aborted) throw new ApiError(0, 'request_timeout');
    throw error;
  } finally {
    clearTimeout(timer);
    options.signal.removeEventListener('abort', onCallerAbort);
  }
}

async function readLessonStream(options: StreamOptions, signal: AbortSignal, touch: () => void): Promise<void> {
  let response: Response;
  try {
    response = await fetch(`${apiBase()}/api/orgs/${options.orgId}/ai/lesson/stream`, {
      method: 'POST',
      headers: {
        accept: 'text/event-stream',
        'content-type': 'application/json',
        authorization: `Bearer ${options.token}`,
      },
      body: JSON.stringify(options.body),
      signal,
    });
  } catch {
    if (signal.aborted) throw new ApiError(0, 'request_aborted');
    throw new ApiError(0, 'network_unavailable');
  }
  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as { error?: { code?: string; message?: string } } | null;
    throw new ApiError(response.status, payload?.error?.code ?? 'ai_unavailable', payload?.error?.message ?? `HTTP ${response.status}`);
  }
  if (!response.body) throw new ApiError(502, 'stream_interrupted');

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let event = 'message';
  let data: string[] = [];
  let done = false;

  const dispatch = () => {
    if (data.length === 0) {
      event = 'message';
      return;
    }
    const raw = data.join('\n');
    const name = event;
    event = 'message';
    data = [];
    try {
      if (name === 'step') {
        const payload = JSON.parse(raw) as StepEvent;
        options.onStep(payload.step, payload.commands, payload.index);
        return;
      }
      if (name === 'done') {
        const payload = JSON.parse(raw) as LessonDone;
        options.onDone(payload);
        done = true;
        return;
      }
      if (name === 'error') {
        const payload = JSON.parse(raw) as { code?: string; message?: string };
        throw new ApiError(502, payload.code ?? 'ai_unavailable', payload.message ?? 'ai_unavailable');
      }
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(502, 'invalid_response');
    }
  };

  const consumeLine = (line: string) => {
    const clean = line.replace(/\r$/, '');
    if (!clean) {
      dispatch();
      return;
    }
    if (clean.startsWith('event:')) {
      event = clean.slice(6).trim();
      return;
    }
    if (clean.startsWith('data:')) data.push(clean.slice(5).trim());
  };

  while (true) {
    const { done: finished, value } = await reader.read();
    if (finished) break;
    touch();
    buffer += decoder.decode(value, { stream: true });
    let newline = buffer.indexOf('\n');
    while (newline >= 0) {
      consumeLine(buffer.slice(0, newline));
      buffer = buffer.slice(newline + 1);
      newline = buffer.indexOf('\n');
    }
  }
  buffer += decoder.decode();
  if (buffer) consumeLine(buffer);
  dispatch();
  if (!done && !signal.aborted) throw new ApiError(502, 'stream_interrupted');
}
