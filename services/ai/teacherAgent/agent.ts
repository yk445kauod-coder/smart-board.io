import { z } from 'zod';
import type { KnowledgeDoc, LessonRequest } from '../../../types';
import { askApiChat, askApiChatStream } from '../assistant';
import { parseAgentReply, extractJsonObject } from './schema';
import { applyAgentActions, nodeRect, type AgentBoard, type AgentNode, type ApplyResult } from './executor';
import { buildTeacherMaterial } from './material';
import { capBudget, checkDestructive, isExplicitClearRequest } from './guards';
import { resolveImages, type ImageResolver } from './images';
import { collides, regionRect, SLIDE_H, SLIDE_W, type Rect, type RegionName } from './layout';
import type { CameraStep, ScreenSize, Viewport } from './camera';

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
  durationMinutes?: number;
  audience?: 'student' | 'class';
  /** Lesson mode from onboarding (for example full lesson or quick explanation). */
  teachingMode?: string;
}

/** What the member currently sees: the React Flow viewport and the screen size in pixels. */
export interface AgentView {
  viewport: Viewport;
  screen: ScreenSize;
}

export interface AgentTurnInput {
  message: string;
  context: AgentContext;
  board: AgentBoard;
  signal?: AbortSignal;
  onProgress?: (text: string) => void;
  /** The teacher's uploaded files. Relevant passages are added to the request. */
  knowledgeDocs?: KnowledgeDoc[];
  /** Turns a picture description into a loadable address, or null when it fails. */
  resolveImage?: ImageResolver;
  /** Current view, so the model knows which part of the slide is on screen. */
  view?: AgentView;
}

export interface AgentTurnResult {
  ok: boolean;
  explanation: string;
  board: AgentBoard;
  applied: number;
  dropped: number;
  skipped: number;
  /** Set when a destructive batch was held back until the teacher confirms. */
  blocked?: 'destructive';
  /** Teacher file names that were used for this reply. */
  sources?: string[];
  /**
   * Camera steps for the App to animate after the board is committed. They are
   * not board state: they never enter undo history.
   */
  camera?: CameraStep[];
}

export const AGENT_TIMEOUT_MS = 50_000;
const AGENT_ATTEMPTS = 2;
const LESSON_BUDGET_MS = 6 * 60_000;
/** Regions the model is told about when it asks where free space is. */
const FREE_REGION_CANDIDATES: RegionName[] = ['top-left', 'top-right', 'bottom-left', 'bottom-right', 'center'];

const isArabic = (language: string): boolean => language.toLowerCase().startsWith('ar');

const elementText = (node: AgentNode): string => {
  const d = node.data;
  const raw = d.text ?? d.content ?? d.label ?? d.title ?? '';
  return String(raw).replace(/\s+/g, ' ').trim().slice(0, 60);
};

/** The part of the slide the screen shows, in board units. */
export function visibleBoardRect(view: AgentView): Rect {
  const z = view.viewport.zoom || 1;
  return {
    x: -view.viewport.x / z,
    y: -view.viewport.y / z,
    w: view.screen.w / z,
    h: view.screen.h / z,
  };
}

/**
 * Compact spatial context for the model: slide size, the visible rectangle, the boxes
 * already taken (with their ids, which only the model sees) and the free named regions.
 */
export function summarizeBoard(board: AgentBoard, isAr: boolean, maxItems = 60, view?: AgentView): string {
  const page = board.pages[board.active];
  const lines: string[] = [
    isAr ? `عدد الصفحات: ${board.pages.length}. الصفحة الحالية ${board.active + 1}: "${page.name}"` : `Pages: ${board.pages.length}. Active page ${board.active + 1}: "${page.name}"`,
    isAr ? `عدد العناصر في الصفحة الحالية: ${page.nodes.length}` : `Elements on the active page: ${page.nodes.length}`,
    isAr ? `حجم الشريحة ${SLIDE_W}x${SLIDE_H} (وحدات اللوحة).` : `Slide size ${SLIDE_W}x${SLIDE_H} (board units).`,
  ];
  if (view) {
    const r = visibleBoardRect(view);
    const box = `x=${Math.round(r.x)} y=${Math.round(r.y)} w=${Math.round(r.w)} h=${Math.round(r.h)}`;
    lines.push(isAr
      ? `المعروض الآن على الشاشة: ${box} (التكبير ${view.viewport.zoom.toFixed(2)}).`
      : `Visible on screen now: ${box} (zoom ${view.viewport.zoom.toFixed(2)}).`);
  }

  const boxes: Array<{ node: AgentNode; rect: Rect }> = [];
  for (const node of page.nodes) {
    const rect = nodeRect(node);
    if (rect) boxes.push({ node, rect });
  }
  lines.push(isAr ? 'المساحات المشغولة (id, النوع، المكان، النص):' : 'Occupied boxes (id, type, box, text):');
  boxes.slice(0, maxItems).forEach(({ node, rect }) => {
    const text = elementText(node);
    const group = typeof node.data.groupId === 'string' ? ' group=yes' : '';
    lines.push(`- id=${node.id} type=${node.type ?? 'unknown'} box=${Math.round(rect.x)},${Math.round(rect.y)},${Math.round(rect.w)}x${Math.round(rect.h)}${group}${text ? ` text="${text}"` : ''}`);
  });
  if (boxes.length > maxItems) lines.push(`... ${boxes.length - maxItems} more boxes`);
  if (boxes.length === 0) lines.push(isAr ? '- الصفحة فارغة' : '- The page is empty');

  const rects = boxes.map((b) => b.rect);
  const free = FREE_REGION_CANDIDATES.filter((name) => !rects.some((r) => collides(regionRect(name), r, 0)));
  const below = regionRect('below', rects);
  const parts = free.map((name) => name);
  if (below.h >= 120) parts.push(`below (y from ${Math.round(below.y)})`);
  lines.push(isAr
    ? `مساحات فاضية: ${parts.length ? parts.join(', ') : 'لا يوجد'}.`
    : `Free regions: ${parts.length ? parts.join(', ') : 'none'}.`);
  return lines.join('\n');
}

export type MaterialState = 'none' | 'matched' | 'nomatch';

export function buildAgentSystem(context: AgentContext, material: MaterialState = 'none'): string {
  const isAr = isArabic(context.language);
  const replyLanguage = isAr ? 'Arabic (Modern Standard, classroom-friendly)' : 'English';
  const lines = [
    'You are the AI Teacher working as an operator of a classroom whiteboard.',
    `Teaching subject: ${context.subject || 'general'}. ${context.topic ? `Topic: ${context.topic}.` : ''}`,
    context.teachingMode ? `Lesson mode: ${context.teachingMode}.` : '',
    `Write all board text and the explanation in ${replyLanguage}. Arabic is RTL; English is LTR.`,
    'Reply with ONE JSON object and nothing else:',
    '{"explanation": "<one or two short sentences for the teacher>", "actions": [ ...actions ]}',
    'The slide is 1600x900. Place things by region and let the board find free space; x and y are optional hints only.',
    'Regions: title, left, right, center, body, full, below, top-left, top-right, bottom-left, bottom-right. Add "region" to any element.',
    'Allowed actions:',
    '{"type":"text","text":"...","region":"left","fontSize":28,"color":"#1f2937"}',
    '{"type":"note","text":"...","region":"right","w":260,"color":"#fef08a"}',
    '{"type":"shape","shape":"rect|ellipse|triangle|diamond","region":"center","w":200,"h":120,"color":"#0F766E","label":"..."}',
    '{"type":"arrow","x1":0,"y1":0,"x2":100,"y2":0,"color":"#334155"}',
    '{"type":"card","kind":"title|concept|definition|example|steps|bullets|summary","title":"...","body":"...","items":["..."],"region":"left"}',
    '{"type":"flow","direction":"row|column","region":"body","nodes":[{"id":"a","label":"..."},{"id":"b","label":"..."}],"edges":[{"from":"a","to":"b"}]}',
    '{"type":"update","id":"<existing id>","text":"...","color":"#..."}',
    '{"type":"move","id":"<existing id>","dx":0,"dy":0}',
    '{"type":"delete","id":"<existing id>"}',
    '{"type":"arrange","ids":["<id>","<id>"],"direction":"row|column","gap":40}',
    '{"type":"align","ids":["<id>","<id>"],"axis":"left|center|right|top|middle|bottom"}',
    '{"type":"addPage","title":"..."}',
    'Camera (optional, only when useful):',
    '{"type":"camera.focus","id":"<id>"} or {"type":"camera.focus","region":"right"} or {"type":"camera.focus","last":true}',
    '{"type":"camera.fit","region":"full"}   {"type":"camera.zoom","zoom":1.2}   {"type":"camera.pan","dx":0,"dy":-200}',
    'Diagrams (the board lays them out; give content only, never coordinates unless the teacher asked for a place):',
    '{"type":"mindMap","center":"...","branches":[{"label":"...","children":["..."]}]}',
    '{"type":"process","steps":["...","..."]}',
    '{"type":"timeline","events":["...","..."]}',
    '{"type":"comparison","headers":["...","..."],"rows":[["...","..."]]}',
    '{"type":"numberLine","min":0,"max":10,"step":1}',
    '{"type":"graph","xRange":[0,10],"yRange":[0,100],"xLabel":"...","yLabel":"...","points":[{"x":2,"y":4,"label":"..."}]}',
    '{"type":"venn","first":{"label":"...","items":["..."]},"second":{"label":"...","items":["..."]},"both":["..."]}',
    '{"type":"cycle","steps":["...","...","..."]}',
    '{"type":"image","description":"short English description of a clear educational picture"}',
    'Rules:',
    '- To change, move or remove something already on the board, use its id from the board summary. Never duplicate it.',
    '- An element marked group=yes belongs to a diagram or card; moving or deleting one of its parts moves or deletes the whole group.',
    '- Ids you invent for new elements are optional; flow node ids are local labels only.',
    '- Use the free regions listed in the board summary. If a page is full the board starts the next slide by itself; do not squeeze more in.',
    '- Lesson content goes in cards: a title card, concept, definition, example, steps or bullets cards, and a summary card at the end. Keep each card short: at most 40 words in the body and 6 items.',
    '- A lesson is not a poster: teach concrete ideas (definitions, facts, worked examples, questions). Pick the diagram that fits: steps as process, parts or ideas as mindMap, sequence of events as timeline, differences as comparison, similar and different as venn, a repeating loop as cycle.',
    '- Use at most one diagram per idea and at most two pictures per reply.',
    '- The camera follows what is written. Add camera actions only to point at something specific or to show a whole region.',
    '- Never delete more than four elements in one reply. Deleting everything on the page is only done when the teacher writes it explicitly.',
    '- No placeholders, no generic encouragement, no repeated titles. At most 25 actions.',
    '- For a simple question with no board change, return "actions": [] and answer in explanation.',
  ];
  if (material === 'matched') {
    lines.push('- A block of teacher files is included. Base the facts on it when it is relevant, and name the file in the explanation in plain words (for example "from your file ..."). Do not mention searching, chunks or retrieval.');
  } else if (material === 'nomatch') {
    lines.push('- The teacher has uploaded files, but none of them matched this request. Do not claim the files say anything about it; answer from general knowledge and say so briefly.');
  }
  return lines.filter(Boolean).join('\n');
}

export function buildAgentUser(message: string, summary: string, materialBlock = ''): string {
  const parts = ['Board summary (active page):', summary, ''];
  if (materialBlock) parts.push(materialBlock, '');
  parts.push('Teacher request:', message);
  return parts.join('\n');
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

const confirmText = (isAr: boolean, removed: number, total: number): string => (isAr
  ? `هذا الطلب سيحذف ${removed} من أصل ${total} عنصراً في هذه الصفحة. لم تتغير اللوحة. إن كنت تريد فعلاً مسح الصفحة كلها فاكتب "امسح الكل".`
  : `This would remove ${removed} of ${total} elements on this page. The board was not changed. If you really want to clear the page, write "delete all".`);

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

  const material = buildTeacherMaterial(input.message, input.knowledgeDocs);
  const materialState: MaterialState = material === null ? 'none' : material.sources.length > 0 ? 'matched' : 'nomatch';
  const system = buildAgentSystem(input.context, materialState);
  const user = buildAgentUser(input.message, summarizeBoard(input.board, isAr, 60, input.view), material?.block ?? '');
  const text = await requestWithRetry(input.context, system, user, input.signal, input.onProgress);
  if (!text) return unchanged('unreachable');

  const reply = parseAgentReply(text);
  // Plain prose with no action envelope is not a usable answer either.
  if (reply.malformed || extractJsonObject(text) === null) return unchanged('malformed');

  const budget = capBudget(reply.actions);
  const actions = budget.actions;
  const dropped = reply.dropped + budget.dropped;
  const sources = material?.sources ?? [];

  if (actions.length === 0) {
    return {
      ok: true,
      explanation: reply.explanation || (isAr ? 'لا يوجد ما يُضاف إلى اللوحة.' : 'Nothing needed to change on the board.'),
      board: input.board,
      applied: 0,
      dropped,
      skipped: 0,
      sources,
    };
  }

  // All-or-nothing guard: a destructive batch without the teacher's own words changes nothing.
  const check = checkDestructive(input.board, actions);
  if (check.destructive && !isExplicitClearRequest(input.message)) {
    return {
      ok: true,
      explanation: confirmText(isAr, check.removed, check.total),
      board: input.board,
      applied: 0,
      dropped,
      skipped: 0,
      blocked: 'destructive',
      sources,
    };
  }

  const images = await resolveImages(actions, input.resolveImage, input.signal);
  try {
    const result: ApplyResult = applyAgentActions(input.board, actions, { isAr, images });
    const fallback = isAr ? 'تم تحديث اللوحة.' : 'The board has been updated.';
    return {
      ok: true,
      explanation: reply.explanation || fallback,
      board: result.board,
      applied: result.applied,
      dropped,
      skipped: result.skipped.length,
      sources,
      camera: result.camera,
    };
  } catch {
    return unchanged('full', dropped);
  }
}

const LessonPlan = z.object({
  title: z.string().trim().min(1).max(160),
  pages: z.array(z.object({
    title: z.string().trim().min(1).max(120),
    points: z.array(z.string().trim().min(1).max(200)).min(1).max(8),
  })).min(2).max(6),
});

export type LessonPlanShape = z.infer<typeof LessonPlan>;

/** Closing note for a lesson run. `stopped` is set when a later page could not be built. */
export function lessonDoneNote(
  isAr: boolean,
  title: string,
  builtPages: number,
  total: number,
  stopped: { pageNo: number; reason: string } | null,
): string {
  const partial = stopped
    ? isAr
      ? ` توقفت عند الصفحة ${stopped.pageNo} (${stopped.reason})، فالصفحات من ${stopped.pageNo} إلى ${total} لم تُضف.`
      : ` It stopped at page ${stopped.pageNo} (${stopped.reason}), so pages ${stopped.pageNo} to ${total} were not added.`
    : '';
  return isAr
    ? `جهّزت درس "${title}" في ${builtPages} من ${total} صفحات.${partial} يمكنك التنقل بين الصفحات التي اكتملت. التراجع لا يحذف الصفحات التي أُضيفت، ويتراجع فقط عن التعديلات التي تليها في الصفحة الحالية.`
    : `I prepared the lesson "${title}" with ${builtPages} of ${total} pages.${partial} You can move between the pages that were completed. Undo does not remove the pages that were added; it only reverts later edits on the current page.`;
}

/**
 * Multi-step "prepare a complete lesson": outline first, then one page per step.
 * Every step works on the in-memory board, so the caller commits the lesson once.
 * If page 1 fails nothing is committed. If a later page fails, the pages already
 * built are kept and the note says which page stopped the run.
 */
/**
 * Builds a whole lesson, one slide at a time. `onStep` reports progress; `onPage` receives each
 * finished slide (its board and camera tour) so the App can show it while the next one is built.
 */
export async function runLessonPlan(
  input: AgentTurnInput,
  onStep?: (done: number, total: number) => void,
  onPage?: (page: AgentTurnResult) => void,
): Promise<AgentTurnResult> {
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
  const planUser = [
    `Lesson request: ${input.message}`,
    `Subject: ${input.context.subject || 'general'}`,
    input.context.topic ? `Topic: ${input.context.topic}` : '',
    input.context.teachingMode ? `Lesson mode: ${input.context.teachingMode}` : '',
    `Duration: ${input.context.durationMinutes ?? 10} minutes.`,
  ].filter(Boolean).join('\n');
  const planText = await requestWithRetry(input.context, planSystem, planUser, input.signal, input.onProgress);
  if (!planText) return failed(isAr ? 'تعذّر تجهيز خطة الدرس' : 'Could not prepare the lesson outline');
  const planParsed = LessonPlan.safeParse(extractJsonObject(planText));
  if (!planParsed.success) return failed(isAr ? 'خطة الدرس جاءت بصيغة غير مفهومة' : 'The lesson outline came back in an unreadable form');
  const plan = planParsed.data;

  let working = input.board;
  let applied = 0;
  let skipped = 0;
  let builtPages = 0;
  let camera: CameraStep[] = [];
  let stopped: { pageNo: number; reason: string } | null = null;
  for (let i = 0; i < plan.pages.length; i += 1) {
    if (Date.now() - started > LESSON_BUDGET_MS) {
      stopped = { pageNo: i + 1, reason: isAr ? 'استغرق تجهيز الدرس وقتاً طويلاً' : 'Preparing the lesson took too long' };
      break;
    }
    const page = plan.pages[i];
    onStep?.(i, plan.pages.length);
    const isLast = i === plan.pages.length - 1;
    const pageMessage = [
      `Lesson "${plan.title}", page ${i + 1} of ${plan.pages.length}.`,
      `Start with an addPage action titled "${page.title}", then build this page with cards:`,
      'a title card for the page, then concept, definition, example, steps or bullets cards for these points, each as its own card.',
      isLast ? 'End this page with a summary card that recaps the lesson.' : '',
      `Cover these points: ${page.points.join('; ')}.`,
      'Include a worked example or question. Add a diagram only when the points describe steps, parts, a sequence or a comparison.',
    ].filter(Boolean).join(' ');
    const step = await runAgentTurn({ ...input, message: pageMessage, board: working });
    if (!step.ok) {
      stopped = { pageNo: i + 1, reason: isAr ? 'تعذّر بناء هذه الصفحة' : 'Could not build this page' };
      break;
    }
    if (step.applied === 0) {
      stopped = { pageNo: i + 1, reason: isAr ? 'لم يصل محتوى لهذه الصفحة' : 'No content came back for this page' };
      break;
    }
    working = step.board;
    applied += step.applied;
    skipped += step.skipped;
    camera = step.camera ?? [];
    builtPages += 1;
    onPage?.({ ...step, ok: true, explanation: '', board: working, camera });
  }

  // Page 1 failing leaves nothing usable: report it and change nothing.
  if (builtPages === 0 && stopped) return failed(stopped.reason, stopped.pageNo);

  onStep?.(plan.pages.length, plan.pages.length);
  const explanation = lessonDoneNote(isAr, plan.title, builtPages, plan.pages.length, stopped);
  return {
    ok: true,
    explanation,
    board: working,
    applied,
    dropped: 0,
    skipped,
    camera,
  };
}
