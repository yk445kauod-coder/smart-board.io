/**
 * Lesson arc: every lesson page is a teaching sequence, in this order:
 * hook (hero picture + one question), concept (labelled picture), process (steps),
 * worked example (formula or solve), check (quiz or simulation), recap (one takeaway line).
 *
 * The arc is table-driven: ARC_TABLE says which action kinds belong to which stage, so a new
 * component (annotated diagram, comparison, flashcards, stat tiles) slots in by adding one row.
 * The same module also upgrades plain sentence cards and lints a page for plain-text sprawl.
 * Pure functions only, so the rules can be tested without a model or a browser.
 */
import { AgentAction } from './schema';
import { wordCount } from './visualFirst';

export const ARC_STAGES = ['hook', 'concept', 'process', 'example', 'check', 'recap'] as const;
export type ArcStage = (typeof ARC_STAGES)[number];

export interface ArcRow {
  stage: ArcStage;
  types?: readonly string[];
  cardKinds?: readonly string[];
}

/** One row per stage. Add a new component kind here and the ordering and the lint pick it up. */
export const ARC_TABLE: readonly ArcRow[] = [
  { stage: 'hook', types: ['image'], cardKinds: ['title'] },
  { stage: 'concept', types: ['scene', 'svg', 'mindMap', 'venn', 'flow', 'graph', 'plot', 'chart', 'geometry', 'infographic', 'comparison'], cardKinds: ['concept', 'definition', 'bullets'] },
  { stage: 'process', types: ['process', 'cycle', 'timeline'], cardKinds: ['steps'] },
  { stage: 'example', types: ['formula', 'solve', 'fraction', 'numberLine'], cardKinds: ['example'] },
  { stage: 'check', types: ['quiz', 'simulation'] },
  { stage: 'recap', cardKinds: ['summary'] },
];

/** Action types that are pictures. A lesson page needs at least one. */
export const PICTURE_TYPES: ReadonlySet<string> = new Set([...ARC_TABLE.flatMap((r) => r.types ?? []), 'motion', 'canvas']);

/** Most of a page may be plain sentences; above this share the page reads as text. */
export const PLAIN_SHARE_MAX = 0.5;

/** Short line for the agent prompt: the arc, the subject hints, and the narrow and camera rules. */
export const ARC_PROMPT_LINE = 'Lesson arc, one page each, in this order: hook (hero picture + one question) > concept (labelled scene) > process (steps) > worked example (formula or solve) > check (quiz or simulation) > recap (one takeaway line). Science: diagram and process. Math: formula and solve. Language: example cards. History: timeline. Geography: map scene. Narrow screen: picture above labels. Camera: focus each section.';

type Obj = Record<string, unknown>;
const obj = (a: AgentAction): Obj => a as unknown as Obj;
const str = (v: unknown): string => (typeof v === 'string' ? v : '');

/** The stage an action belongs to, or null when it is structural (camera, text label, page header). */
export function arcStage(action: AgentAction, firstPicture: boolean): ArcStage | null {
  const a = obj(action);
  if (action.type === 'text') {
    if (a.region === 'below') return 'recap';
    if (/[?؟]/.test(str(a.text))) return 'hook';
    return null;
  }
  if ((action.type === 'scene' || action.type === 'image') && firstPicture) return 'hook';
  const byType = ARC_TABLE.find((r) => r.types?.includes(action.type));
  if (byType) return byType.stage;
  if (action.type === 'card') {
    const kind = str(a.kind);
    return ARC_TABLE.find((r) => r.cardKinds?.includes(kind))?.stage ?? null;
  }
  return null;
}

function sortSegment(segment: AgentAction[]): AgentAction[] {
  let pictureSeen = false;
  let last = 0;
  const rows = segment.map((action, index) => {
    const stage = arcStage(action, !pictureSeen);
    if (PICTURE_TYPES.has(action.type)) pictureSeen = true;
    // Structural actions (camera moves, labels) stay next to the stage that came before them.
    const rank = stage ? ARC_STAGES.indexOf(stage) : last;
    last = rank;
    return { action, index, rank };
  });
  return rows.sort((x, y) => x.rank - y.rank || x.index - y.index).map((r) => r.action);
}

/** Split a reply into pages: each addPage starts a new page. */
export function pagesOf(actions: AgentAction[]): AgentAction[][] {
  const pages: AgentAction[][] = [];
  let current: AgentAction[] = [];
  for (const action of actions) {
    if (action.type === 'addPage') {
      if (current.length) pages.push(current);
      current = [];
      continue;
    }
    current.push(action);
  }
  if (current.length) pages.push(current);
  return pages;
}

/** Put each page in arc order. The sort is stable, so actions inside one stage keep their order. */
export function orderByArc(actions: AgentAction[]): AgentAction[] {
  const out: AgentAction[] = [];
  let segment: AgentAction[] = [];
  for (const action of actions) {
    if (action.type === 'addPage') {
      out.push(...sortSegment(segment), action);
      segment = [];
    } else {
      segment.push(action);
    }
  }
  out.push(...sortSegment(segment));
  return out;
}

/** Sentences of a body: split on full stops, question marks and line breaks. */
export function sentencesOf(text: string): string[] {
  return text.split(/(?<=[.!?؟۔])\s+|\n+/).map((s) => s.trim()).filter(Boolean);
}

const firstWords = (s: string, n: number): string => s.trim().split(/\s+/).filter(Boolean).slice(0, n).join(' ');

/**
 * A plain explanation card with three or more sentences becomes a title (kept as large text)
 * and a numbered process with short step labels. Cards that already carry a list are left alone.
 */
export function upgradePlainCards(actions: AgentAction[]): AgentAction[] {
  return actions.flatMap((action): AgentAction[] => {
    if (action.type !== 'card') return [action];
    const a = obj(action);
    if (!['concept', 'definition', 'example'].includes(str(a.kind))) return [action];
    if (Array.isArray(a.items) && a.items.length > 0) return [action];
    const sentences = sentencesOf(str(a.body));
    if (sentences.length < 3) return [action];
    const steps = AgentAction.safeParse({ type: 'process', steps: sentences.slice(0, 6).map((s) => firstWords(s, 6)) });
    if (!steps.success) return [action];
    const title = str(a.title).trim();
    const head = title ? AgentAction.safeParse({ type: 'text', text: title, fontSize: 34, region: a.region }) : null;
    return head?.success ? [head.data, steps.data] : [steps.data];
  });
}

/** A loose sentence on the board: a free text line of five words or more that is not the takeaway strip. */
const LOOSE_MIN_WORDS = 5;
const isLooseSentence = (action: AgentAction): boolean =>
  action.type === 'text' && obj(action).region !== 'below' && wordCount(str(obj(action).text)) >= LOOSE_MIN_WORDS;

/**
 * Two or more loose sentences on one page become one mind map: the page title is the centre and
 * each sentence becomes a short branch label (first four words). A set of ideas is a picture, not a column of text.
 */
export function looseSentencesToMap(actions: AgentAction[], isAr: boolean): AgentAction[] {
  const loose = actions.filter(isLooseSentence);
  if (loose.length < 2) return actions;
  const title = actions.find((a) => a.type === 'text' && !isLooseSentence(a) && typeof obj(a).fontSize === 'number' && (obj(a).fontSize as number) >= 34);
  const centre = firstWords(str(title ? obj(title).text : ''), 4) || (isAr ? 'الفكرة' : 'Idea');
  const map = AgentAction.safeParse({ type: 'mindMap', center: centre, branches: loose.slice(0, 5).map((a) => ({ label: firstWords(str(obj(a).text), 4) })) });
  if (!map.success) return actions;
  const out: AgentAction[] = [];
  let placed = false;
  for (const action of actions) {
    if (!isLooseSentence(action)) {
      out.push(action);
      continue;
    }
    if (!placed) out.push(map.data);
    placed = true;
  }
  return out;
}

const isPlainText = (action: AgentAction): boolean => {
  const a = obj(action);
  if (action.type === 'card') return str(a.kind) !== 'title';
  if (action.type === 'text') return a.region !== 'below' && wordCount(str(a.text)) > 4;
  // A bare circle or a box with no label is an empty shape: it reads as plain text on the board.
  if (action.type === 'shape') return !str(a.label).trim();
  return false;
};

export interface ArcPageLint {
  index: number;
  plain: number;
  pictures: number;
  plainShare: number;
  pass: boolean;
}

/** Per page: how many plain-text items and pictures it has, and whether it passes the anti-sterile rule. */
export function arcLint(actions: AgentAction[]): ArcPageLint[] {
  return pagesOf(actions).map((page, index) => {
    let plain = 0;
    let pictures = 0;
    for (const action of page) {
      if (PICTURE_TYPES.has(action.type)) pictures += 1;
      else if (isPlainText(action)) plain += 1;
    }
    const total = plain + pictures;
    const plainShare = total ? Math.round((plain / total) * 100) / 100 : 0;
    return { index, plain, pictures, plainShare, pass: pictures >= 1 && plainShare <= PLAIN_SHARE_MAX };
  });
}
