import { z } from 'zod';
import type { LessonRequest } from '../../../types';
import { askApiChat, askApiChatStream } from '../assistant';
import { parseAgentReply, extractJsonObject } from './schema';
import { applyAgentActions, type AgentBoard, type AgentNode } from './executor';

/**
 * The one central AI Teacher agent. It reads a compact summary of the board,
 * asks the existing chat route (Workers AI, then OpenRouter, then Pollinations on
 * the server) for a structured reply, validates it, and returns the next board
 * state. It never touches React state itself; the caller commits the result.
 */

export interface AgentContext {
  subject: string;
  language: string;
  topic?: string;
  /** Onboarding details for this board; all optional and skippable. */
  teacherName?: string;
  teachingMode?: 'classroom' | 'online' | 'self-study';
  /** Names of the source files the teacher attached (text only is sent, never file contents here). */
  materialNames?: string[];
  durationMinutes?: number;
  audience?: 'student' | 'class';
}

export interface AgentTurnInput {
  message: string;
  context: AgentContext;
  board: AgentBoard;
  signal?: AbortSignal;
  onProgress?: (text: string) => void;
}

export interface AgentTurnResult {
  ok: boolean;
  explanation: string;
  board: AgentBoard;
  applied: number;
  dropped: number;
  skipped: number;
}

export const AGENT_TIMEOUT_MS = 50_000;
const AGENT_ATTEMPTS = 2;
const LESSON_BUDGET_MS = 6 * 60_000;

const isArabic = (language: string): boolean => language.toLowerCase().startsWith('ar');

const elementText = (node: AgentNode): string => {
  const d = node.data;
  const raw = d.text ?? d.content ?? d.label ?? d.title ?? '';
  return String(raw).replace(/\s+/g, ' ').trim().slice(0, 80);
};

/** Compact, id-bearing view of the active page for the model. */
export function summarizeBoard(board: AgentBoard, isAr: boolean, maxItems = 60): string {
  const page = board.pages[board.active];
  const lines = [
    isAr ? `عدد الصفحات: ${board.pages.length}. الصفحة الحالية ${board.active + 1}: "${page.name}"` : `Pages: ${board.pages.length}. Active page ${board.active + 1}: "${page.name}"`,
    isAr ? `عدد العناصر في الصفحة الحالية: ${page.nodes.length}` : `Elements on the active page: ${page.nodes.length}`,
  ];
  page.nodes.slice(0, maxItems).forEach((node) => {
    const text = elementText(node);
    lines.push(`- id=${node.id} type=${node.type ?? 'unknown'} x=${Math.round(node.position.x)} y=${Math.round(node.position.y)}${text ? ` text="${text}"` : ''}`);
  });
  if (page.nodes.length > maxItems) lines.push(`... ${page.nodes.length - maxItems} more elements`);
  return lines.join('\n');
}

const TEACHING_MODE_TEXT: Record<NonNullable<AgentContext['teachingMode']>, string> = {
  classroom: 'in a classroom',
  online: 'as an online session',
  'self-study': 'for self-study',
};

/** Short, optional lines from onboarding. Empty fields add nothing. */
export function buildOnboardingLines(context: AgentContext): string[] {
  const lines: string[] = [];
  if (context.teacherName?.trim()) lines.push(`The teacher's name is ${context.teacherName.trim()}.`);
  if (context.teachingMode) lines.push(`The lesson is taught ${TEACHING_MODE_TEXT[context.teachingMode]}.`);
  const materials = (context.materialNames ?? []).map((n) => n.trim()).filter(Boolean);
  if (materials.length) {
    lines.push(`The teacher attached these source files: ${materials.join(', ')}. Use them when relevant and do not invent details beyond what the teacher gave.`);
  }
  return lines;
}

export function buildAgentSystem(context: AgentContext): string {
  const isAr = isArabic(context.language);
  const replyLanguage = isAr ? 'Arabic (Modern Standard, classroom-friendly)' : 'English';
  return [
    'You are the AI Teacher working as an operator of a classroom whiteboard.',
    `Teaching subject: ${context.subject || 'general'}. ${context.topic ? `Topic: ${context.topic}.` : ''}`,
    ...buildOnboardingLines(context),
    `Write all board text and the explanation in ${replyLanguage}. Arabic is RTL; English is LTR.`,
    'Reply with ONE JSON object and nothing else:',
    '{"explanation": "<one or two short sentences for the teacher>", "actions": [ ...actions ]}',
    'Allowed actions (pixels, origin top-left, board about 1600x900; keep x in 80..1400 and y in 80..800):',
    '{"type":"text","text":"...","x":0,"y":0,"fontSize":28,"color":"#1f2937"}',
    '{"type":"note","text":"...","x":0,"y":0,"w":260,"color":"#fef08a"}',
    '{"type":"shape","shape":"rect|ellipse|triangle|diamond","x":0,"y":0,"w":200,"h":120,"color":"#0F766E","label":"..."}',
    '{"type":"arrow","x1":0,"y1":0,"x2":100,"y2":0,"color":"#334155"}',
    '{"type":"flow","direction":"row|column","x":0,"y":0,"nodes":[{"id":"a","label":"..."},{"id":"b","label":"..."}],"edges":[{"from":"a","to":"b"}]}',
    '{"type":"update","id":"<existing id>","text":"...","color":"#..."}',
    '{"type":"move","id":"<existing id>","dx":0,"dy":0}',
    '{"type":"delete","id":"<existing id>"}',
    '{"type":"arrange","ids":["<id>","<id>"],"direction":"row|column","gap":40}',
    '{"type":"addPage","title":"..."}',
    'Rules:',
    '- To change, move or remove something already on the board, use its id from the board summary. Never duplicate it.',
    '- Ids you invent for new elements are optional; flow node ids are local labels only.',
    '- A lesson is not a poster: teach concrete ideas (definitions, facts, worked examples, questions). Use a flow or shapes when there are steps, causes or parts.',
    '- No placeholders, no generic encouragement, no repeated titles. At most 25 actions.',
    '- For a simple question with no board change, return "actions": [] and answer in explanation.',
  ].join('\n');
}

export function buildAgentUser(message: string, summary: string): string {
  return ['Board summary (active page):', summary, '', 'Teacher request:', message].join('\n');
}

const abortError = (): Error => {
  const error = new Error('aborted');
  error.name = 'AbortError';
  return error;
};

/** One model call with a timeout. Returns null when the providers gave nothing usable. */
async function callChatOnce(
  context: AgentContext,
  system: string,
  user: string,
  signal: AbortSignal | undefined,
  onProgress?: (text: string) => void,
): Promise<string | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), AGENT_TIMEOUT_MS);
  const forwardAbort = () => controller.abort();
  signal?.addEventListener('abort', forwardAbort, { once: true });
  const req: LessonRequest = {
    mode: 'full-board',
    prompt: user,
    language: context.language,
    subject: context.subject,
    detail: 'brief',
    durationMinutes: context.durationMinutes,
    audience: context.audience,
  };
  try {
    let viaApi = await askApiChatStream(req, system, user, controller.signal, onProgress);
    if (!viaApi) viaApi = await askApiChat(req, system, user, controller.signal);
    return viaApi?.text?.trim() ? viaApi.text : null;
  } catch (error) {
    if (signal?.aborted) throw abortError();
    if ((error as Error).name === 'AbortError') return null;
    return null;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', forwardAbort);
  }
}

async function requestWithRetry(
  context: AgentContext,
  system: string,
  user: string,
  signal: AbortSignal | undefined,
  onProgress?: (text: string) => void,
): Promise<string | null> {
  for (let attempt = 1; attempt <= AGENT_ATTEMPTS; attempt += 1) {
    if (signal?.aborted) throw abortError();
    const text = await callChatOnce(context, system, user, signal, onProgress);
    if (text) return text;
  }
  return null;
}

const failureText = (isAr: boolean, reason: 'unreachable' | 'malformed' | 'full'): string => {
  if (reason === 'unreachable') {
    return isAr
      ? 'تعذّر الوصول إلى المعلم الذكي الآن. لم تتغير اللوحة. حاول مرة أخرى بعد لحظات.'
      : 'The AI Teacher is unreachable right now. The board was not changed. Please try again in a moment.';
  }
  if (reason === 'malformed') {
    return isAr
      ? 'لم أستطع قراءة رد المعلم الذكي بشكل صحيح. لم تتغير اللوحة. اكتب طلبك بصيغة أبسط.'
      : 'I could not read the AI Teacher reply correctly. The board was not changed. Try a simpler request.';
  }
  return isAr
    ? 'الصفحة ممتلئة ولا يمكن إضافة المزيد. لم تتغير اللوحة.'
    : 'This page is full and nothing more can be added. The board was not changed.';
};

/** One request from the teacher: ask the model, validate, apply the batch in memory. */
export async function runAgentTurn(input: AgentTurnInput): Promise<AgentTurnResult> {
  const isAr = isArabic(input.context.language);
  const unchanged = (reason: 'unreachable' | 'malformed' | 'full', dropped = 0): AgentTurnResult => ({
    ok: false,
    explanation: failureText(isAr, reason),
    board: input.board,
    applied: 0,
    dropped,
    skipped: 0,
  });

  const system = buildAgentSystem(input.context);
  const user = buildAgentUser(input.message, summarizeBoard(input.board, isAr));
  const text = await requestWithRetry(input.context, system, user, input.signal, input.onProgress);
  if (!text) return unchanged('unreachable');

  const reply = parseAgentReply(text);
  if (reply.malformed) return unchanged('malformed');

  let next: AgentBoard = input.board;
  let applied = 0;
  let skipped = 0;
  if (reply.actions.length > 0) {
    try {
      const result = applyAgentActions(input.board, reply.actions, { isAr });
      next = result.board;
      applied = result.applied;
      skipped = result.skipped.length;
    } catch {
      return unchanged('full', reply.dropped);
    }
  }

  const fallback = reply.actions.length > 0
    ? (isAr ? 'تم تحديث اللوحة.' : 'The board has been updated.')
    : (isAr ? 'لا يوجد ما يُضاف إلى اللوحة.' : 'Nothing needed to change on the board.');
  return {
    ok: true,
    explanation: reply.explanation || fallback,
    board: next,
    applied,
    dropped: reply.dropped,
    skipped,
  };
}

const LessonPlan = z.object({
  title: z.string().trim().min(1).max(160),
  pages: z.array(z.object({
    title: z.string().trim().min(1).max(120),
    points: z.array(z.string().trim().min(1).max(200)).min(1).max(8),
  })).min(2).max(6),
});

export type LessonPlanShape = z.infer<typeof LessonPlan>;

/**
 * Multi-step "prepare a complete lesson": outline first, then one page per step.
 * Every step works on the in-memory board, so the caller commits the whole lesson
 * once. If any step fails, nothing is committed.
 */
export async function runLessonPlan(input: AgentTurnInput, onStep?: (done: number, total: number) => void): Promise<AgentTurnResult> {
  const isAr = isArabic(input.context.language);
  const started = Date.now();
  const failed = (reason: string, pageNo?: number): AgentTurnResult => ({
    ok: false,
    explanation: isAr
      ? `${reason}${pageNo ? ` (الصفحة ${pageNo})` : ''}. لم تتغير اللوحة، جرّب مرة أخرى.`
      : `${reason}${pageNo ? ` (page ${pageNo})` : ''}. The board was not changed. Please try again.`,
    board: input.board,
    applied: 0,
    dropped: 0,
    skipped: 0,
  });

  const planSystem = [
    'You plan a classroom lesson. Reply with ONE JSON object and nothing else:',
    '{"title": "...", "pages": [{"title": "...", "points": ["...", "..."]}]}',
    'Use 3 to 6 pages. Each page has 2 to 6 concrete points (definitions, facts, examples, questions).',
    `Write in ${isAr ? 'Arabic' : 'English'}.`,
  ].join('\n');
  const planUser = `Lesson request: ${input.message}\nSubject: ${input.context.subject || 'general'}\nDuration: ${input.context.durationMinutes ?? 10} minutes.`;
  const planText = await requestWithRetry(input.context, planSystem, planUser, input.signal, input.onProgress);
  if (!planText) return failed(isAr ? 'تعذّر تجهيز خطة الدرس' : 'Could not prepare the lesson outline');
  const planParsed = LessonPlan.safeParse(extractJsonObject(planText));
  if (!planParsed.success) return failed(isAr ? 'خطة الدرس جاءت بصيغة غير مفهومة' : 'The lesson outline came back in an unreadable form');
  const plan = planParsed.data;

  let working = input.board;
  let applied = 0;
  let skipped = 0;
  for (let i = 0; i < plan.pages.length; i += 1) {
    if (Date.now() - started > LESSON_BUDGET_MS) return failed(isAr ? 'استغرق تجهيز الدرس وقتاً طويلاً' : 'Preparing the lesson took too long', i + 1);
    const page = plan.pages[i];
    onStep?.(i, plan.pages.length);
    const pageMessage = [
      `Lesson "${plan.title}", page ${i + 1} of ${plan.pages.length}.`,
      `Start with an addPage action titled "${page.title}", then fill that new page only.`,
      `Cover these points: ${page.points.join('; ')}.`,
      'Include a worked example or question, and a flow or shapes when the points describe steps or parts.',
    ].join(' ');
    const step = await runAgentTurn({ ...input, message: pageMessage, board: working });
    if (!step.ok) return failed(isAr ? 'تعذّر بناء هذه الصفحة' : 'Could not build this page', i + 1);
    if (step.applied === 0) return failed(isAr ? 'لم يصل محتوى لهذه الصفحة' : 'No content came back for this page', i + 1);
    working = step.board;
    applied += step.applied;
    skipped += step.skipped;
  }

  onStep?.(plan.pages.length, plan.pages.length);
  return {
    ok: true,
    explanation: isAr
      ? `جهّزت درس "${plan.title}" في ${plan.pages.length} صفحات. يمكنك التنقل بينها. التراجع لا يحذف الصفحات التي أُضيفت، ويتراجع فقط عن التعديلات التي تليها في الصفحة الحالية.`
      : `I prepared the lesson "${plan.title}" on ${plan.pages.length} pages. You can move between them. Undo does not remove the pages that were added; it only reverts later edits on the current page.`,
    board: working,
    applied,
    dropped: 0,
    skipped,
  };
}
