/**
 * Visual-first lesson pages: the reply is reshaped so a page is a picture with short labels,
 * not a stack of cards. Pure functions only, so the rules can be tested without a model.
 */
import { AgentAction } from './schema';
import { nodeRect, type AgentNode, type AgentPage } from './executor';

/** Most words of card body text on one lesson page. */
export const BODY_WORD_BUDGET = 25;
/** Share of the page area that should be pictures (diagrams, scenes, graphs). */
export const VISUAL_SHARE_TARGET = 0.7;
/** Added to the page request when a built page is text-only, so the single repair asks for pictures. */
export const VISUAL_REPAIR_LINE = 'Important: the last try was text only. Redo this page as a picture: one scene, flow, mind map, graph or diagram with short labels. Cards only for the title and one takeaway.';

export const wordCount = (s: string): number => s.trim().split(/\s+/).filter(Boolean).length;

const firstWords = (s: string, n: number): string => s.trim().split(/\s+/).filter(Boolean).slice(0, n).join(' ');

const itemText = (v: unknown): string => {
  if (typeof v === 'string') return v.trim();
  if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>;
    const t = o.text ?? o.label ?? o.title;
    return typeof t === 'string' ? t.trim() : '';
  }
  return '';
};

/** Title and short body as free canvas text: no band, no box. Only for cards that carry no list. */
function freeTextCard(a: Record<string, unknown>, title: string): AgentAction[] | null {
  // The body is not cut here: the page budget below moves the words past the limit to a new page.
  const body = typeof a.body === 'string' ? a.body.trim() : '';
  if (!title && !body) return null;
  const pos: Record<string, unknown> = {};
  if (a.x !== undefined) pos.x = a.x;
  if (a.y !== undefined) pos.y = a.y;
  if (a.region !== undefined) pos.region = a.region;
  const parts: Record<string, unknown>[] = [];
  if (title) parts.push({ type: 'text', text: title, fontSize: a.kind === 'title' ? 44 : 34, ...pos });
  if (body) parts.push({ type: 'text', text: body, fontSize: 24, ...pos });
  const parsed = parts.map((p) => AgentAction.safeParse(p));
  return parsed.every((p) => p.success) ? parsed.map((p) => (p.success ? p.data : null)).filter((p): p is AgentAction => p !== null) : null;
}

/**
 * Reshape card-heavy actions: steps become a process, bullets become a mind map,
 * and card body text is cut to one page budget. Actions that do not validate are kept as they were.
 */
export const TAKEAWAY_WORDS = 12;
export const TAKEAWAY_SIZE = 34;
export const CALLOUT_FIGURE_SIZE = 64;
export const CALLOUT_LABEL_SIZE = 34;
export const CALLOUT_MAX = 2;

/** A number in page text becomes a big figure with a short label. Only whole number tokens the page already has are used. */
const FIGURE_TOKEN = /^[0-9\u0660-\u0669]+(?:[.,][0-9\u0660-\u0669]+)?%?$|^[0-9\u0660-\u0669]+(?:[.,][0-9\u0660-\u0669]+)?\u066A?$/;
export function calloutFrom(text: string): { figure: string; label: string } | null {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const at = words.findIndex((w, i) => i > 0 && FIGURE_TOKEN.test(w));
  if (at < 0) return null;
  const figure = words[at];
  const label = firstWords(words.filter((_, i) => i !== at).join(' '), 5);
  return label ? { figure, label } : null;
}

const takeawayLine = (a: Record<string, unknown>, items: string[], title: string): string => {
  const body = typeof a.body === 'string' ? a.body.trim() : '';
  const source = body || items.join('. ') || title;
  return firstWords(source, TAKEAWAY_WORDS);
};

/** Most pictures (scenes, diagrams, graphs, process, mind maps) on one lesson page. Extra ones go to a new page. */
export const VISUAL_BLOCK_BUDGET = 5;
/** On phone-width screens a lesson page keeps at most three pictures; the rest go to the next page. */
export const PHONE_VISUAL_BLOCK_BUDGET = 3;
export function visualBlockBudget(): number {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return VISUAL_BLOCK_BUDGET;
  return window.matchMedia('(max-width: 640px)').matches ? PHONE_VISUAL_BLOCK_BUDGET : VISUAL_BLOCK_BUDGET;
}
/** Most words in one label on a lesson page (diagram nodes, steps, branch labels). */
export const LABEL_WORD_BUDGET = 4;
/** Action types that count as one picture block on a page. */
export const VISUAL_TYPES: ReadonlySet<string> = new Set([
  'scene', 'image', 'process', 'mindMap', 'timeline', 'comparison', 'numberLine', 'graph', 'chart', 'plot',
  'flow', 'cycle', 'venn', 'geometry', 'infographic', 'fraction',
]);

export interface LessonPageShape {
  /** Actions that stay on this page. */
  page: AgentAction[];
  /** Actions that did not fit: pictures beyond the block budget and body words beyond the word budget. */
  overflow: AgentAction[];
}

const clampWords = (v: unknown): unknown => (typeof v === 'string' ? firstWords(v, LABEL_WORD_BUDGET) : v);

const clampBranch = (b: unknown): unknown => {
  if (!b || typeof b !== 'object') return b;
  const o = { ...(b as Record<string, unknown>) };
  if (typeof o.label === 'string') o.label = clampWords(o.label);
  if (Array.isArray(o.children)) {
    o.children = o.children.map((c) => (c && typeof c === 'object' && typeof (c as Record<string, unknown>).label === 'string'
      ? { ...(c as Record<string, unknown>), label: clampWords((c as Record<string, unknown>).label) }
      : c));
  }
  return o;
};

/** Labels on a lesson page are at most LABEL_WORD_BUDGET words. Titles and body text are not labels and are left alone. */
export function clampLabels(action: AgentAction): AgentAction {
  const a: Record<string, unknown> = { ...(action as unknown as Record<string, unknown>) };
  if (action.type === 'shape' && typeof a.label === 'string') a.label = clampWords(a.label);
  if (action.type === 'text' && (typeof a.fontSize !== 'number' || (a.fontSize !== 24 && a.fontSize < 34)) && typeof a.text === 'string') {
    a.text = clampWords(a.text);
  }
  if ((action.type === 'process' || action.type === 'cycle') && Array.isArray(a.steps)) a.steps = a.steps.map(clampWords);
  if (action.type === 'timeline' && Array.isArray(a.events)) a.events = a.events.map(clampWords);
  if (action.type === 'mindMap') {
    if (typeof a.center === 'string') a.center = clampWords(a.center);
    if (Array.isArray(a.branches)) a.branches = a.branches.map(clampBranch);
  }
  const parsed = AgentAction.safeParse(a);
  return parsed.success ? parsed.data : action;
}

export function shapeLessonPage(actions: AgentAction[], isAr: boolean, first = true): LessonPageShape {
  const out: AgentAction[] = [];
  const takeaways: string[] = [];
  const numberSources: string[] = [];
  for (const action of actions) {
    if (action.type === 'text' && typeof (action as unknown as Record<string, unknown>).text === 'string') {
      numberSources.push(String((action as unknown as Record<string, unknown>).text));
    }
    if (action.type !== 'card') {
      out.push(action);
      continue;
    }
    const a = action as unknown as Record<string, unknown>;
    const items = (Array.isArray(a.items) ? a.items : []).map(itemText).filter(Boolean);
    const title = typeof a.title === 'string' ? a.title : '';
    if (a.kind === 'summary') {
      // A summary card becomes the one-line takeaway strip at the foot of the page, with no box.
      const line = takeawayLine(a, items, title.trim());
      if (line) takeaways.push(line);
      continue;
    }
    if (typeof a.body === 'string') numberSources.push(a.body);
    numberSources.push(...items);
    let converted: AgentAction | null = null;
    // Any card that carries a list becomes a picture: steps become a process, other lists a mind map
    // with 3-5 labelled nodes joined by connectors. The title stays as large free text, no box.
    if (a.kind === 'steps' && items.length >= 2) {
      const candidate = { type: 'process', steps: items.slice(0, 8).map((x) => firstWords(x, LABEL_WORD_BUDGET)) };
      converted = AgentAction.safeParse(candidate).success ? AgentAction.parse(candidate) : null;
    } else if (items.length >= 2) {
      const center = firstWords(title, 4) || (isAr ? 'الفكرة' : 'Idea');
      const branches = items.slice(0, 5).map((x) => ({ label: firstWords(x, 4) }));
      const candidate = { type: 'mindMap', center, branches };
      converted = AgentAction.safeParse(candidate).success ? AgentAction.parse(candidate) : null;
    }
    if (converted) {
      const head = title.trim() ? freeTextCard({ kind: 'title', x: a.x, y: a.y, region: a.region }, title.trim()) : null;
      out.push(...(head ?? []), converted);
      continue;
    }
    // A card with one list item or body text only is free text on the canvas, never a bordered box.
    const lone = items.length === 1 ? { ...a, body: items[0] } : a;
    const free = items.length <= 1 ? freeTextCard(lone, title.trim()) : null;
    if (free) out.push(...free);
    else out.push(action);
  }
  // At most VISUAL_BLOCK_BUDGET pictures stay on the page; the others go to the overflow page, in order.
  const overflow: AgentAction[] = [];
  const fitted: AgentAction[] = [];
  let visuals = 0;
  for (const action of out) {
    if (!VISUAL_TYPES.has(action.type)) {
      fitted.push(clampLabels(action));
      continue;
    }
    if (visuals < visualBlockBudget()) {
      visuals += 1;
      fitted.push(clampLabels(action));
    } else {
      overflow.push(action);
    }
  }
  // One page budget for body text, spent in order: the first cards keep their words.
  // Body lines of free text (24pt) count against the same budget. Words past the budget move to the overflow page.
  let used = 0;
  const kept: AgentAction[] = [];
  for (const action of fitted) {
    const a = action as unknown as Record<string, unknown>;
    const key = action.type === 'card' ? 'body' : action.type === 'text' && a.fontSize === 24 ? 'text' : '';
    const body = key && typeof a[key] === 'string' ? (a[key] as string) : '';
    if (!key || !body) {
      kept.push(action);
      continue;
    }
    const left = Math.max(0, BODY_WORD_BUDGET - used);
    const n = wordCount(body);
    used += Math.min(n, left);
    if (n <= left) {
      kept.push(action);
      continue;
    }
    // The words past the budget go to a new page as plain body text at the same size, never smaller.
    const restText = body.trim().split(/\s+/).filter(Boolean).slice(left).join(' ');
    const rest = AgentAction.safeParse({ type: 'text', text: restText, fontSize: 24 });
    if (rest.success) overflow.push(rest.data);
    if (left === 0 && action.type === 'text') continue;
    const cut = left === 0 ? undefined : firstWords(body, left);
    const next: Record<string, unknown> = { ...a, [key]: cut };
    if (cut === undefined) delete next[key];
    const parsed = AgentAction.safeParse(next);
    kept.push(parsed.success ? parsed.data : action);
  }
  // Number callouts: up to two figures already on the page, each with its label, placed on the right.
  const callouts: AgentAction[] = [];
  for (const source of first ? numberSources : []) {
    if (callouts.length >= CALLOUT_MAX * 2) break;
    const hit = calloutFrom(source);
    if (!hit) continue;
    const big = AgentAction.safeParse({ type: 'text', text: hit.figure, fontSize: CALLOUT_FIGURE_SIZE, region: 'right' });
    const small = AgentAction.safeParse({ type: 'text', text: hit.label, fontSize: CALLOUT_LABEL_SIZE, region: 'right' });
    if (big.success && small.success) callouts.push(big.data, small.data);
  }
  const strip = first && takeaways.length ? AgentAction.safeParse({ type: 'text', text: takeaways[0], fontSize: TAKEAWAY_SIZE, region: 'below' }) : null;
  return { page: [...kept, ...callouts, ...(strip?.success ? [strip.data] : [])], overflow };
}

/** Reshape a lesson page: its actions, followed by any overflow pages (each under the same caps). */
export function normaliseVisualFirst(actions: AgentAction[], isAr: boolean): AgentAction[] {
  return shapeLessonPage(actions, isAr).page;
}

/**
 * Splits one page's actions into the pages a lesson needs. The first entry is the page itself; each
 * later entry is a new page for what did not fit. Pages never shrink text to fit.
 */
export function fitLessonPages(actions: AgentAction[], isAr: boolean): AgentAction[][] {
  const first = shapeLessonPage(actions, isAr, true);
  const pages: AgentAction[][] = [first.page];
  let pending = first.overflow;
  for (let guard = 0; pending.length > 0 && guard < 20; guard += 1) {
    const next = shapeLessonPage(pending, isAr, false);
    pages.push(next.page);
    pending = next.overflow;
  }
  return pages;
}

export interface PageVisualScore {
  visualShare: number;
  bodyWords: number;
  visuals: number;
  pass: boolean;
}

const isVisualNode = (node: AgentNode, groupSize: Map<string, number>): boolean => {
  if (node.type === 'scene' || node.type === 'image') return true;
  if (node.data.type === 'scene' || node.data.type === 'image') return true;
  const group = typeof node.data.groupId === 'string' ? node.data.groupId : '';
  return group !== '' && (groupSize.get(group) ?? 0) >= 3;
};

/** How much of a page is pictures, and how many body words it carries. */
export function scorePageVisuals(page: AgentPage | undefined): PageVisualScore {
  if (!page) return { visualShare: 0, bodyWords: 0, visuals: 0, pass: false };
  const groupSize = new Map<string, number>();
  for (const n of page.nodes) {
    const g = typeof n.data.groupId === 'string' ? n.data.groupId : '';
    if (g) groupSize.set(g, (groupSize.get(g) ?? 0) + 1);
  }
  let visualArea = 0;
  let textArea = 0;
  let visuals = 0;
  let bodyWords = 0;
  for (const n of page.nodes) {
    const rect = nodeRect(n);
    const area = rect ? rect.w * rect.h : 0;
    const body = typeof n.data.body === 'string' ? n.data.body : '';
    bodyWords += wordCount(body);
    if (isVisualNode(n, groupSize)) {
      visualArea += area;
      visuals += 1;
    } else if (n.type === 'text' || n.type === 'note' || n.type === 'shape') {
      textArea += area;
      // A short label is not body text; a sentence on the page is.
      const words = [n.data.text, n.data.content].find((v): v is string => typeof v === 'string') ?? '';
      if (!body && wordCount(words) > 4) bodyWords += wordCount(words);
    }
  }
  const total = visualArea + textArea;
  const visualShare = total > 0 ? visualArea / total : 0;
  return {
    visualShare: Math.round(visualShare * 100) / 100,
    bodyWords,
    visuals,
    pass: visuals > 0 && visualShare >= VISUAL_SHARE_TARGET && bodyWords <= BODY_WORD_BUDGET,
  };
}

/**
 * Keep the prompt inside a character budget: lines are kept in order until the budget is spent.
 * Put the core rules first; the optional ones come last and are the ones dropped.
 */
export function fitPromptLines(lines: string[], maxChars: number): string[] {
  const kept: string[] = [];
  let total = 0;
  for (const line of lines) {
    const cost = line.length + 1;
    if (total + cost > maxChars) break;
    kept.push(line);
    total += cost;
  }
  return kept;
}
