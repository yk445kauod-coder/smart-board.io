/**
 * Schema for the canvas action the AI Teacher sends ("type": "canvas").
 * Small free models write loose shapes, so the normaliser accepts near misses:
 * layout names with spaces or dashes, items as plain strings, children under
 * "points" or "subs", links as pairs or objects. Anything it cannot read is dropped.
 * Coordinates are never needed: the layout engine decides where things go.
 */
import { z } from 'zod';
import type { CanvasSource } from './types';

export type { CanvasSource } from './types';

export const CANVAS_LAYOUTS = [
  'mindmap', 'flow', 'kanban', 'timeline', 'matrix', 'cluster', 'frame', 'stickies', 'concept',
] as const;
export type CanvasLayout = (typeof CANVAS_LAYOUTS)[number];

export interface CanvasTree {
  text: string;
  color?: string;
  source?: CanvasSource;
  children: CanvasTree[];
}

export interface CanvasLink {
  from: number;
  to: number;
  label?: string;
}

export interface CanvasSpec {
  layout: CanvasLayout;
  title?: string;
  items: CanvasTree[];
  links: CanvasLink[];
  source?: CanvasSource;
}

export const CANVAS_LIMITS = {
  items: 24,
  children: 8,
  depth: 3,
  text: 110,
  branches: 8,
  concept: 12,
  groups: 6,
} as const;

/** The action as the executor receives it: a loose object that must say type "canvas". */
export const CanvasActionSchema = z.looseObject({ type: z.literal('canvas') });

const LAYOUT_ALIASES: Record<string, CanvasLayout> = {
  mindmap: 'mindmap', mind: 'mindmap', mindmaps: 'mindmap', map: 'mindmap', radial: 'mindmap', tree: 'mindmap', branches: 'mindmap',
  flow: 'flow', flowchart: 'flow', process: 'flow', steps: 'flow', sequence: 'flow', chain: 'flow',
  kanban: 'kanban', columns: 'kanban', stages: 'kanban', board: 'kanban',
  timeline: 'timeline', time: 'timeline', chronology: 'timeline', history: 'timeline',
  matrix: 'matrix', quadrants: 'matrix', grid2x2: 'matrix', '2x2': 'matrix', swot: 'matrix',
  cluster: 'cluster', clusters: 'cluster', groups: 'cluster', group: 'cluster', themes: 'cluster',
  frame: 'frame', frames: 'frame', section: 'frame', sections: 'frame',
  stickies: 'stickies', sticky: 'stickies', stickynotes: 'stickies', notes: 'stickies', cards: 'stickies',
  concept: 'concept', conceptmap: 'concept', concepts: 'concept', network: 'concept', graph: 'concept',
};

const ITEM_KEYS = ['items', 'points', 'nodes', 'cards', 'columns', 'groups', 'steps', 'events', 'branches', 'list', 'notes', 'children'] as const;
const TEXT_KEYS = ['text', 't', 'title', 'label', 'name', 'value', 'content', 'point', 'item', 'idea', 'step', 'card', 'note', 'heading', 'topic'] as const;
const CHILD_KEYS = ['children', 'items', 'subs', 'subitems', 'points', 'notes', 'cards', 'nodes', 'branches', 'details', 'sub'] as const;
const LINK_KEYS = ['links', 'edges', 'connections', 'relations', 'arrows'] as const;
const COLOR_NAMES: Record<string, string> = {
  yellow: '#fde68a', pink: '#fbcfe8', green: '#bbf7d0', blue: '#bfdbfe', orange: '#fed7aa', violet: '#ddd6fe', purple: '#ddd6fe', teal: '#99f6e4',
};

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const keyOf = (s: string): string => s.toLowerCase().replace(/[\s_\-.]/g, '');

/** Clean text for the board: one line, no wrapping quotes, clamped with an ellipsis. */
export function cleanCanvasText(value: unknown): string {
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  if (typeof value !== 'string') return '';
  let t = value.replace(/\s+/g, ' ').trim().replace(/^["'“”«»]+|["'“”«»]+$/g, '').trim();
  if (t.length > CANVAS_LIMITS.text) t = `${t.slice(0, CANVAS_LIMITS.text - 1).trimEnd()}…`;
  return t;
}

function colorOf(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const v = value.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(v)) return v;
  return COLOR_NAMES[v.toLowerCase()];
}

/** Where a note came from. Accepts "p. 3", "page": 3, "section", or a source object. */
export function normalizeSource(raw: unknown): CanvasSource | undefined {
  if (raw === undefined || raw === null) return undefined;
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw >= 1 && raw < 10000 ? { page: Math.floor(raw) } : undefined;
  if (typeof raw === 'string') {
    // "p. 3", "page 3" or "ص 3" name a page; anything else is a section heading.
    const pageMatch = /(?:\bp\.?\s*|\bpage\s*|ص\s*)(\d{1,4})\b/i.exec(raw);
    if (pageMatch && Number(pageMatch[1]) >= 1) return { page: Number(pageMatch[1]) };
    const section = cleanCanvasText(raw);
    return section ? { section } : undefined;
  }
  if (!isObj(raw)) return undefined;
  const doc = cleanCanvasText(raw.doc ?? raw.file ?? raw.document ?? raw.name);
  const sec = cleanCanvasText(raw.section ?? raw.chapter ?? raw.heading);
  const pageRaw = Number(raw.page ?? raw.p ?? raw.pageNumber);
  const page = Number.isFinite(pageRaw) && pageRaw >= 1 && pageRaw < 10000 ? Math.floor(pageRaw) : undefined;
  if (!doc && !sec && page === undefined) return undefined;
  return { ...(doc ? { doc } : {}), ...(sec ? { section: sec } : {}), ...(page !== undefined ? { page } : {}) };
}

function textOf(o: Record<string, unknown>): string {
  for (const k of TEXT_KEYS) {
    const t = cleanCanvasText(o[k]);
    if (t) return t;
  }
  return '';
}

function listOf(o: Record<string, unknown>, keys: readonly string[]): unknown[] | null {
  for (const k of keys) {
    const v = o[k];
    if (Array.isArray(v)) return v;
  }
  return null;
}

export function toTree(raw: unknown, depth = 0): CanvasTree | null {
  if (typeof raw === 'string' || typeof raw === 'number') {
    const text = cleanCanvasText(raw);
    return text ? { text, children: [] } : null;
  }
  if (!isObj(raw)) return null;
  const text = textOf(raw);
  if (!text) return null;
  const kids = depth + 1 < CANVAS_LIMITS.depth ? (listOf(raw, CHILD_KEYS) ?? []) : [];
  const children = kids
    .slice(0, CANVAS_LIMITS.children)
    .map((c) => toTree(c, depth + 1))
    .filter((c): c is CanvasTree => c !== null);
  const color = colorOf(raw.color);
  const source = normalizeSource(raw.source ?? raw.ref ?? raw.page);
  return {
    text,
    children,
    ...(color ? { color } : {}),
    ...(source ? { source } : {}),
  };
}

function inferLayout(items: CanvasTree[]): CanvasLayout {
  return items.some((i) => i.children.length > 0) ? 'mindmap' : 'stickies';
}

function normalizeLinks(raw: unknown, items: CanvasTree[]): CanvasLink[] {
  if (!Array.isArray(raw)) return [];
  const indexOf = (v: unknown): number => {
    if (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < items.length) return v;
    const text = cleanCanvasText(v);
    if (!text) return -1;
    return items.findIndex((i) => i.text === text);
  };
  const out: CanvasLink[] = [];
  for (const entry of raw.slice(0, 20)) {
    let from = -1;
    let to = -1;
    let label: string | undefined;
    if (Array.isArray(entry)) {
      from = indexOf(entry[0]);
      to = indexOf(entry[1]);
      label = cleanCanvasText(entry[2]) || undefined;
    } else if (isObj(entry)) {
      from = indexOf(entry.from ?? entry.source ?? entry.a);
      to = indexOf(entry.to ?? entry.target ?? entry.b);
      label = cleanCanvasText(entry.label ?? entry.text ?? entry.name) || undefined;
    }
    if (from >= 0 && to >= 0 && from !== to) out.push({ from, to, ...(label ? { label } : {}) });
  }
  return out;
}

/**
 * Turns a model's canvas action into a clean spec. Returns null when nothing usable is left.
 * Never throws: bad input is dropped, not fatal.
 */
export function normalizeCanvasAction(raw: unknown): CanvasSpec | null {
  if (!isObj(raw)) return null;
  const rawLayout = raw.layout ?? raw.kind ?? raw.template ?? raw.style;
  const layout = typeof rawLayout === 'string' ? LAYOUT_ALIASES[keyOf(rawLayout)] : undefined;
  let list: unknown[] | null = listOf(raw, ITEM_KEYS);
  if (!list && typeof raw.items === 'string') list = raw.items.split('\n');
  if (!list) list = [];
  const items = list
    .slice(0, CANVAS_LIMITS.items)
    .map((c) => toTree(c, 0))
    .filter((c): c is CanvasTree => c !== null);
  if (items.length === 0) return null;
  const title = cleanCanvasText(raw.title ?? raw.root ?? raw.center ?? raw.topic ?? raw.heading ?? raw.name) || undefined;
  const source = normalizeSource(raw.source ?? raw.from ?? raw.reference);
  let linkRaw: unknown = undefined;
  for (const k of LINK_KEYS) if (raw[k] !== undefined) { linkRaw = raw[k]; break; }
  return {
    layout: layout ?? inferLayout(items),
    ...(title ? { title } : {}),
    items,
    links: normalizeLinks(linkRaw, items),
    ...(source ? { source } : {}),
  };
}

/** How many top-level items and children a spec holds. Used by the fit loop. */
export function countUnits(spec: CanvasSpec): number {
  if (spec.layout !== 'mindmap') return spec.items.length;
  return spec.items.length + spec.items.reduce((s, i) => s + i.children.length, 0);
}
