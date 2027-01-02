import type { MotionRequest } from './mograph/motion';
import { AGENT_SYSTEM_START, buildPageMessage, buildPlanSystem, buildPlanUser } from '../../../shared/ai/teacherPrompts';
import { promptIdsLine } from './simulations/registry';
import { modelPromptLine } from './model3d';
import { r3dfrPromptLine } from './r3dfr';
import { normalizePlan } from './normalize';
import { z } from 'zod';
import type { KnowledgeDoc, LessonRequest } from '../../../types';
import { askApiChat, askApiChatStream } from '../assistant';
import { parseAgentReply, extractJsonObject, type AgentAction } from './schema';
import { readReply, runToolLoop } from './toolLoop';
import { toolPromptLines } from './tools/prompt';
import { applyAgentActions, nodeRect, type AgentBoard, type AgentNode, type ApplyResult } from './executor';
import { buildTeacherMaterial } from './material';
import { capBudget, checkDestructive, isExplicitClearRequest } from './guards';
import { resolveImages, type ImageResolver } from './images';
import { collides, regionRect, SLIDE_H, SLIDE_W, type Rect, type RegionName } from './layout';
import type { CameraStep, ScreenSize, Viewport } from './camera';
import { fallbackSceneAction, scenePromptLines } from './scenes/chooser';
import { SIM_IDS } from './simulations/registry';
import { fitLessonPages, fitPromptLines, normaliseVisualFirst, scorePageVisuals, VISUAL_REPAIR_LINE } from './visualFirst';
import { ARC_PROMPT_LINE, looseSentencesToMap, orderByArc, upgradePlainCards } from './lessonArc';
import { buildWorldDigest, DIGEST_TOKEN_BUDGET } from './world';
import { defaultEffectsFor, sanitizeBeats, type FxBeat } from './agentFx';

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
  /** A lesson page: pictures first, cards only as a takeaway, and a scene is always added. */
  visualPage?: boolean;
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
  /** Effects to play in order after the board is committed (default ones when the reply sent none). */
  beats?: FxBeat[];
  motions?: MotionRequest[];
  /** Lesson pages only: the actions for new pages that the page caps pushed out, in order. */
  overflow?: AgentAction[][];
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

/** The board digest the model reads: viewport, elements in reading order, free space and problems. */
export function summarizeBoard(board: AgentBoard, isAr: boolean, view?: AgentView): string {
  return buildWorldDigest(board, { isAr, view, budget: DIGEST_TOKEN_BUDGET }).text;
}

export type MaterialState = 'none' | 'matched' | 'nomatch';

/** Character budget for the agent system prompt (about 1000 tokens), so small-context models still fit. */
export const SYSTEM_PROMPT_BUDGET_CHARS = 6000;

export function buildAgentSystem(context: AgentContext, material: MaterialState = 'none'): string {
  const isAr = isArabic(context.language);
  const replyLanguage = isAr ? 'Arabic (Modern Standard, classroom-friendly)' : 'English';
  // Short on purpose: small models follow a compact list of names better than a long manual.
  const lines = [
    `${AGENT_SYSTEM_START} of a classroom whiteboard.`,
    `Subject: ${context.subject || 'general'}. ${context.topic ? `Topic: ${context.topic}.` : ''}`,
    context.teachingMode ? `Lesson mode: ${context.teachingMode}.` : '',
    `Write board text and the explanation in ${replyLanguage}.`,
    modelPromptLine(),
    r3dfrPromptLine(),
    'Reply with ONE JSON object only: {"explanation": "one short sentence", "actions": [...]}',
    'Actions, one per line. Spell the "type" exactly as written here:',
    'text {text, region} | note {text, region} (also called sticky) | shape {shape: rect|ellipse|triangle|diamond, label, region}',
    'arrow {x1, y1, x2, y2} | card {kind: title|concept|definition|example|steps|bullets|summary, title, body, items, region}',
    'mindMap {center, branches: [{label, children}]} | flow {nodes: [{id, label}], edges: [{from, to}]}',
    'process {steps} | timeline {events} | cycle {steps} | comparison {headers, rows} | kanban {columns}',
    'canvas {layout: mindmap|flow|kanban|timeline|matrix|cluster|frame|stickies|concept, ...}',
    'numberLine {min, max, step} | formula {tex} | solve {steps, notes} | plot {fns, xRange, yRange, points} | graph {xRange, yRange, points}',
    'chart {kind, labels, values} | fraction {num, den} | geometry {kind, labels, angles} | venn {first, second, both} | quiz {question, choices, answer}',
    'infographic {kind, items, headers, rows} | image {description, caption, frame}',
    'svg {svg, caption, preset}: one inline SVG picture (sanitised; viewBox 0 0 1600 900)',
    'infographic kinds: annotated, compare, flashcards, hero, stats (rows [[front,back]] or [[value,caption]])',
    `simulation {sim: ${SIM_IDS.join('|')}, params, autoplay}`,
    'motion {target or targets: [ids], preset: pop|pulse|shake|fade|reveal|draw|sweep, stagger} | motion {preset: intro_title|counter|concept_reveal, text, value}',
    'camera.focus {id|region|last} | camera.zoom {zoom} | camera.pan {dx, dy} | camera.fit {region}',
    'effects: "beats": [{"effects": [{"kind": spotlight|pulse|sweep|laserTrail|pointer|drawOn|appear|disappear|shake|stamp|zoomCallout|penTrail, "target": id}]}]',
    'addPage {title} | update {id, text} | move {id, dx, dy} | delete {id} | arrange {ids, direction} | align {ids, axis}',
    'resize {id, w, h} | restyle {id, color, bold} | replaceText {id, find, replace} | duplicate {id, at} | swap {a, b} | group {ids} | layer {id, to} | annotate {id, kind} | clearRegion {region} | undoLast {}',
    'Place with "at": {"right_of": id} | {"below": id} | {"inside": region} | {"between": [id, id]} | {"align": "left|center|right|top|middle|bottom"} | {"grid": {"cols": 3, "row": 0, "col": 1}} | {"near": id}.',
    ...scenePromptLines(),
    promptIdsLine(),
    'Regions: title, body, left, right, center, full, below, top-left, top-right, bottom-left, bottom-right. The slide is 1600x900 and the board finds free space: give a region, not coordinates.',
    'Rules:',
    '- Lesson pages are pictures first: one scene, flow, mindMap, graph or diagram per idea, with short labels (max 6 words each). Cards only for the page title and one takeaway strip. Body text on a page: at most 25 words in total.',
    '- Teach concrete facts, definitions and worked examples, not general praise.',
    '- Text and notes can use Markdown and LaTeX: **bold**, lists, $x^2$, $$\\frac{a}{b}$$, \\ce{H2O}.',
    '- To change or remove something already on the board, use its id from the board summary. Never duplicate it. An element marked group=yes moves or deletes with its group.',
    '- Delete at most 4 elements in one reply. At most 25 actions. One diagram per idea, at most 2 pictures.',
    '- Camera actions only to point at something specific.',
    '- A simple question with no board change: "actions": [] and answer in explanation.',
    ARC_PROMPT_LINE,
  ];
  // Placed right after the rules so the character budget below never drops it.
  const materialLine =
    material === 'matched'
      ? '- A block of teacher files is included. Base the facts on it when it is relevant, and name the file in the explanation in plain words (for example "from your file ..."). Do not mention searching, chunks or retrieval.'
      : material === 'nomatch'
        ? '- The teacher has uploaded files, but none of them matched this request. Do not claim the files say anything about it; answer from general knowledge and say so briefly.'
        : '';
  if (materialLine) lines.splice(lines.indexOf('Rules:') + 1, 0, materialLine);
  // The whole system prompt has a character budget; the core rules come first and are kept.
  return fitPromptLines(lines.filter(Boolean), SYSTEM_PROMPT_BUDGET_CHARS).join('\n');
}

/**
 * The tool-format system prompt. It lists the tools generated from the registry (name and
 * required arguments only), so the prompt stays short for small models.
 */
export function buildToolSystem(context: AgentContext, material: MaterialState = 'none'): string {
  const isAr = isArabic(context.language);
  const replyLanguage = isAr ? 'Arabic (Modern Standard, classroom-friendly)' : 'English';
  const lines = [
    `${AGENT_SYSTEM_START} of a classroom whiteboard.`,
    `Subject: ${context.subject || 'general'}. ${context.topic ? `Topic: ${context.topic}.` : ''}`,
    context.teachingMode ? `Lesson mode: ${context.teachingMode}.` : '',
    `Write board text and the explanation in ${replyLanguage}.`,
    modelPromptLine(),
    'Reply with ONE JSON object only: {"explanation": "one short sentence", "calls": [{"tool": "name", "args": {...}}]}',
    'Tools (name(required args)). Give the args by name; other args are optional:',
    ...toolPromptLines(),
    'Place with args.at: {"right_of": id} | {"below": id} | {"inside": region} | {"grid": {"cols": 3, "row": 0, "col": 1}}.',
    promptIdsLine(),
    'Regions: title, body, left, right, center, full, below, top-left, top-right, bottom-left, bottom-right. The slide is 1600x900: give a region, not coordinates.',
    'Rules:',
    '- To look first, send only Read tools. Their results come back, then you send the board calls.',
    '- Lesson pages are pictures first: one scene, flow, mindMap, graph or diagram per idea, short labels. Cards only for the title and one takeaway. Body text at most 25 words.',
    '- Teach concrete facts, definitions and worked examples, not general praise.',
    '- Text can use Markdown and LaTeX: **bold**, $x^2$, \\ce{H2O}.',
    '- To change or remove something on the board, use its id from the board summary. Never duplicate it.',
    '- Delete at most 4 elements in one reply. At most 25 calls. One diagram per idea, at most 2 pictures.',
    '- Camera calls only to point at something specific.',
    '- A simple question with no board change: "calls": [] and answer in explanation.',
  ];
  const materialLine =
    material === 'matched'
      ? '- A block of teacher files is included. Base the facts on it when relevant, and name the file in the explanation in plain words. Do not mention searching or chunks.'
      : material === 'nomatch'
        ? '- The teacher has uploaded files, but none of them matched this request. Do not claim the files say anything about it; answer from general knowledge and say so briefly.'
        : '';
  if (materialLine) lines.splice(lines.indexOf('Rules:') + 1, 0, materialLine);
  return fitPromptLines(lines.filter(Boolean), SYSTEM_PROMPT_BUDGET_CHARS).join('\n');
}

export function buildAgentUser(message: string, summary: string, materialBlock = ''): string {
  const parts = ['Board summary (active page):', summary, ''];
  if (materialBlock) parts.push(materialBlock, '');
  parts.push('Teacher request:', message);
  return parts.join('\n');
}

/** The one repair round: the model sees its own reply and which actions failed, and sends the whole reply again. */
export function buildRepairUser(user: string, previousText: string, skipped: string[], isAr: boolean): string {
  const failed = skipped.slice(0, 6).map((s) => s.slice(0, 120)).join('; ');
  return [
    user,
    '',
    isAr ? 'ردك السابق:' : 'Your previous reply:',
    previousText.slice(0, 1200),
    '',
    isAr ? `أفعال لم تُنفذ: ${failed}` : `These actions could not be applied: ${failed}`,
    isAr
      ? 'أرسل الرد كاملاً مرة واحدة فقط كـ JSON واحد مصحح، واستخدم المعرفات الموجودة في ملخص اللوحة فقط.'
      : 'Send the whole reply once more as ONE corrected JSON object. Use only ids from the board digest.',
  ].join('\n');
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
  // Tool format first; the legacy action prompt is the single-shot fallback inside the loop.
  const system = buildToolSystem(input.context, materialState);
  const legacySystem = buildAgentSystem(input.context, materialState);
  const user = buildAgentUser(input.message, summarizeBoard(input.board, isAr, input.view), material?.block ?? '');
  const loop = await runToolLoop({
    system,
    legacySystem,
    user,
    board: input.board,
    isAr,
    first: (s, u) => requestWithRetry(input.context, s, u, input.signal, input.onProgress),
    next: (s, u) => callChatOnce(input.context, s, u, input.signal, input.onProgress),
  });
  const text = loop.text;
  if (!text) return unchanged('unreachable');

  const reply = loop.reply;
  // Plain prose with no tool calls or action envelope is not a usable answer either.
  if (!reply || reply.malformed || extractJsonObject(text) === null) return unchanged('malformed');

  const budget = capBudget(reply.actions);
  // Lesson pages are reshaped first: cards become a process or mind map, body text is cut to one page budget.
  // Each page is first put in lesson-arc order (hook, concept, process, example, check, recap), then split to new pages when over the caps (pictures, body words), never smaller type.
  const arcOrdered = input.visualPage ? orderByArc(looseSentencesToMap(upgradePlainCards(normaliseVisualFirst(budget.actions, isAr)), isAr)) : budget.actions;
  const shapedPages = input.visualPage ? fitLessonPages(arcOrdered, isAr) : [arcOrdered];
  const shaped = shapedPages[0] ?? [];
  // When the model drew no picture, a scene that matches the lesson words is added (a generic one on lesson pages), so the page is never bare text.
  const actions = fallbackSceneAction(shaped, `${input.message} ${reply.explanation}`, isAr, input.visualPage === true);
  const overflow = shapedPages.slice(1).map((p) => fallbackSceneAction(p, `${input.message} ${reply.explanation}`, isAr, true));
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
    let finalActions = actions;
    let explanation = reply.explanation;
    let result: ApplyResult = applyAgentActions(input.board, actions, { isAr, images });
    // One repair round: the model sees which actions failed and sends the whole reply again.
    // Its batch is used only when it fails less and it does not wipe more than the teacher asked for.
    if (result.skipped.length > 0 && !input.signal?.aborted) {
      const repairSystem = loop.fellBack ? legacySystem : system;
      const fixedText = await callChatOnce(input.context, repairSystem, buildRepairUser(user, text, result.skipped, isAr), input.signal, input.onProgress);
      const fixed = fixedText ? readReply(fixedText, input.board, isAr) : null;
      if (fixed && !fixed.malformed && fixed.actions.length > 0) {
        const fixedActions = capBudget(fixed.actions).actions;
        const wipes = checkDestructive(input.board, fixedActions).destructive && !isExplicitClearRequest(input.message);
        if (!wipes) {
          const second = applyAgentActions(input.board, fixedActions, { isAr, images });
          if (second.skipped.length < result.skipped.length) {
            result = second;
            finalActions = fixedActions;
            explanation = fixed.explanation || explanation;
          }
        }
      }
    }
    const fallback = isAr ? 'تم تحديث اللوحة.' : 'The board has been updated.';
    // Effects: the reply's own beats when it sent a valid list, otherwise defaults for what changed.
    const sent = sanitizeBeats((extractJsonObject(text) as { beats?: unknown } | null)?.beats);
    const beats: FxBeat[] = sent.length > 0 ? sent : result.applied > 0 ? [{ effects: defaultEffectsFor(finalActions.map((a) => a.type)) }] : [];
    return {
      ok: true,
      explanation: explanation || fallback,
      board: result.board,
      applied: result.applied,
      dropped,
      skipped: result.skipped.length,
      sources,
      camera: result.camera,
      beats: beats.filter((b) => b.effects.length > 0),
      motions: result.motions,
      overflow,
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

/** Read a lesson outline from a model reply; null when the reply is not usable. */
export function parseLessonPlan(text: string): LessonPlanShape | null {
  const parsed = LessonPlan.safeParse(normalizePlan(extractJsonObject(text)));
  return parsed.success ? parsed.data : null;
}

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

  const planSystem = buildPlanSystem(isAr);
  const planUser = buildPlanUser(input.message, input.context);
  const planText = await requestWithRetry(input.context, planSystem, planUser, input.signal, input.onProgress);
  if (!planText) return failed(isAr ? 'تعذّر تجهيز خطة الدرس' : 'Could not prepare the lesson outline');
  const planParsed = LessonPlan.safeParse(normalizePlan(extractJsonObject(planText)));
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
    const pageMessage = buildPageMessage(plan, i);
    let step = await runAgentTurn({ ...input, message: pageMessage, board: working, visualPage: true });
    // One repair for a text-only page: the same page is asked again, with the picture rule repeated.
    if (step.ok && step.applied > 0 && !scorePageVisuals(step.board.pages[step.board.active]).pass) {
      const retry = await runAgentTurn({ ...input, message: `${pageMessage} ${VISUAL_REPAIR_LINE}`, board: working, visualPage: true });
      const before = scorePageVisuals(step.board.pages[step.board.active]).visualShare;
      if (retry.ok && retry.applied > 0 && scorePageVisuals(retry.board.pages[retry.board.active]).visualShare > before) step = retry;
    }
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
    // What the page caps pushed out is built on a new page right after, so nothing shrinks to fit.
    for (const extra of step.overflow ?? []) {
      if (extra.length === 0) continue;
      const title = `${page.title} (${isAr ? 'تابع' : 'cont.'})`;
      const next = applyAgentActions(working, [{ type: 'addPage', title } as AgentAction, ...extra], { isAr });
      working = next.board;
      applied += next.applied;
      camera = next.camera ?? camera;
      onPage?.({ ...step, ok: true, explanation: '', board: working, camera, overflow: [] });
    }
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
