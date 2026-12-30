import type { LessonRequest } from '../../types';
import { buildOfflineLesson } from '../../services/ai/omnirouter/offlineLesson';
import { textToBoardCommands } from '../../services/ai/omnirouter/providers';
import { isPlainResponseMode } from '../../services/ai/omnirouter/validate';
import { createRouter } from './providers';
import { isAgentEnvelope } from '../../services/ai/teacherAgent/schema';

export interface LegacyChatBody {
  req: LessonRequest;
  system: string;
  user: string;
}

export interface LegacyChatResult {
  text: string;
  provider: string;
  model: string;
  latencyMs: number;
  fallback: boolean;
}

const MAX_PROMPT = 20_000;
const MAX_SYSTEM = 20_000;

export function readLegacyBody(raw: unknown): LegacyChatBody {
  if (!raw || typeof raw !== 'object') throw new Error('body must be an object');
  const record = raw as Record<string, unknown>;
  const req = record.req;
  if (!req || typeof req !== 'object') throw new Error('req is required');
  const request = req as LessonRequest;
  if (typeof request.prompt !== 'string' || request.prompt.trim().length < 2) throw new Error('prompt is required');
  if (request.prompt.length > MAX_PROMPT) throw new Error('prompt is too long');
  if (typeof record.system !== 'string' || !record.system.trim()) throw new Error('system is required');
  if (typeof record.user !== 'string' || !record.user.trim()) throw new Error('user is required');
  if (record.system.length > MAX_SYSTEM || record.user.length > MAX_PROMPT) throw new Error('prompt is too long');
  return { req: request, system: record.system, user: record.user };
}

export function legacyOffline(req: LessonRequest): LegacyChatResult {
  const actions = buildOfflineLesson(req);
  if (!actions.length) throw new Error('offline builder produced no commands');
  return {
    text: JSON.stringify(actions),
    provider: 'offline',
    model: 'offline-deterministic',
    latencyMs: 0,
    fallback: true,
  };
}

export async function completeLegacyChat(
  env: unknown,
  body: LegacyChatBody,
  signal?: AbortSignal,
): Promise<LegacyChatResult> {
  const plain = isPlainResponseMode(body.req.mode);
  try {
    const result = await createRouter(env as Parameters<typeof createRouter>[0]).complete({
      task: plain ? 'explain' : 'draw',
      messages: [
        { role: 'system', content: body.system },
        { role: 'user', content: body.user },
      ],
      signal,
      validate: (text) => {
        if (plain) return;
        if (textToBoardCommands(text).length === 0 && !isAgentEnvelope(text)) throw new Error('no executable board commands');
      },
    });
    return { ...result, fallback: false };
  } catch (error) {
    if ((error as Error).name === 'AbortError') throw error;
    if (plain) throw error;
    return legacyOffline(body.req);
  }
}

export async function streamLegacyChat(
  env: unknown,
  body: LegacyChatBody,
  onDelta: (text: string) => void,
  signal?: AbortSignal,
): Promise<LegacyChatResult> {
  const plain = isPlainResponseMode(body.req.mode);
  try {
    const result = await createRouter(env as Parameters<typeof createRouter>[0]).stream({
      task: plain ? 'explain' : 'draw',
      messages: [
        { role: 'system', content: body.system },
        { role: 'user', content: body.user },
      ],
      signal,
      onDelta: (text) => onDelta(text),
      validate: (text) => {
        if (plain) return;
        if (textToBoardCommands(text).length === 0 && !isAgentEnvelope(text)) throw new Error('no executable board commands');
      },
    });
    return { ...result, fallback: false };
  } catch (error) {
    if ((error as Error).name === 'AbortError') throw error;
    if (plain) throw error;
    // Streaming deltas are not applied to the board until the final payload,
    // so an invalid stream can safely fall back to the deterministic lesson.
    return legacyOffline(body.req);
  }
}
