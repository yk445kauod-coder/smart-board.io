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

/** POST a lesson request and parse the server's SSE step stream. */
export async function streamLesson(options: StreamOptions): Promise<void> {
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
      signal: options.signal,
    });
  } catch {
    if (options.signal.aborted) throw new ApiError(0, 'request_aborted');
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
  if (!done && !options.signal.aborted) throw new ApiError(502, 'stream_interrupted');
}
