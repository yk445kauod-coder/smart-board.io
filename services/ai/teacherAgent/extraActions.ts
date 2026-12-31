/**
 * Extra board actions for the AI Teacher: resize, restyle, replace text, duplicate, swap,
 * group, layer order, annotate (underline, circle, box, bracket, arrow) and clear region.
 * Each handler works on the page it is given and reports either an effect or a skip reason.
 * They never throw: a bad request is skipped, so the rest of the batch still applies.
 * This file imports only types from the executor, so the executor can import it without a cycle.
 */
import type { AgentNode, AgentPage } from './executor';
import { insideRect, regionRect, unionRect, type Rect, type RegionName } from './layout';
import type { AtSpec } from './placement';

export const EXTRA_TYPES = [
  'resize', 'restyle', 'replaceText', 'duplicate', 'swap', 'group', 'layer', 'annotate', 'clearRegion',
] as const;

export const CLEAR_REGION_MAX_GROUPS = 4;

export interface ExtraContext {
  page: AgentPage;
  isAr: boolean;
  findIndex: (id: string) => number;
  rectOf: (node: AgentNode) => Rect | null;
  placeBox: (w: number, h: number, where: { at?: AtSpec; region?: RegionName }) => Rect;
  newId: () => string;
  skip: (reason: string) => void;
}

export interface ExtraAction {
  type: (typeof EXTRA_TYPES)[number];
  [key: string]: unknown;
}

const textOf = (node: AgentNode): string | undefined => {
  if (node.type === 'note') return typeof node.data.content === 'string' ? node.data.content : undefined;
  if (node.type === 'shape') return typeof node.data.label === 'string' ? node.data.label : undefined;
  return typeof node.data.text === 'string' ? node.data.text : undefined;
};

const setTextOf = (node: AgentNode, value: string): void => {
  if (node.type === 'note') node.data.content = value;
  else if (node.type === 'shape') node.data.label = value;
  else node.data.text = value;
};

const groupKey = (node: AgentNode): string => (typeof node.data.groupId === 'string' ? `g:${node.data.groupId}` : `n:${node.id}`);

/** Union rectangle of an element's whole group (or the element alone). */
const boxOf = (ctx: ExtraContext, node: AgentNode): Rect | null => {
  const key = groupKey(node);
  const members = ctx.page.nodes.filter((n) => groupKey(n) === key);
  return unionRect(members.map((n) => ctx.rectOf(n)).filter((r): r is Rect => r !== null));
};

/** Applies one extra action. Returns true when it changed the board (or was a deliberate no-op). */
export function applyExtraAction(action: ExtraAction, ctx: ExtraContext): boolean {
  const a = action as Record<string, unknown> & { type: string };
  const find = (id: unknown): AgentNode | null => {
    if (typeof id !== 'string') return null;
    const i = ctx.findIndex(id);
    return i < 0 ? null : ctx.page.nodes[i];
  };
  const missing = (id: unknown): boolean => {
    ctx.skip(`${a.type}:${String(id)} not on the board`);
    return false;
  };

  switch (a.type) {
    case 'resize': {
      const node = find(a.id);
      if (!node) return missing(a.id);
      if (node.type === 'arrow') {
        ctx.skip('resize: arrows are lines');
        return false;
      }
      if (typeof a.w === 'number') node.data.width = a.w;
      if (typeof a.h === 'number') node.data.height = a.h;
      return true;
    }
    case 'restyle': {
      const node = find(a.id);
      if (!node) return missing(a.id);
      if (typeof a.color === 'string') node.data.color = a.color;
      if (typeof a.fontSize === 'number' && node.type === 'text') node.data.fontSize = a.fontSize;
      if (typeof a.bold === 'boolean') node.data.bold = a.bold;
      return true;
    }
    case 'replaceText': {
      const node = find(a.id);
      if (!node) return missing(a.id);
      const current = textOf(node);
      const needle = typeof a.find === 'string' ? a.find : '';
      if (current === undefined || !needle || !current.includes(needle)) {
        ctx.skip(`replaceText:${String(a.id)} text not found`);
        return false;
      }
      setTextOf(node, current.split(needle).join(typeof a.replace === 'string' ? a.replace : ''));
      return true;
    }
    case 'duplicate': {
      const node = find(a.id);
      if (!node) return missing(a.id);
      const rect = ctx.rectOf(node);
      if (!rect) {
        ctx.skip('duplicate: nothing to copy');
        return false;
      }
      const at = (a.at as AtSpec | undefined) ?? { right_of: node.id };
      const box = ctx.placeBox(rect.w, rect.h, { at });
      const copy = structuredClone(node) as AgentNode;
      copy.id = ctx.newId();
      copy.position = { x: box.x, y: box.y };
      if (typeof copy.data.groupId === 'string') delete copy.data.groupId;
      ctx.page.nodes.push(copy);
      return true;
    }
    case 'swap': {
      const first = find(a.a);
      const second = find(a.b);
      if (!first) return missing(a.a);
      if (!second) return missing(a.b);
      const pos = first.position;
      first.position = second.position;
      second.position = pos;
      return true;
    }
    case 'group': {
      const ids = Array.isArray(a.ids) ? a.ids : [];
      const members = ids.map((id) => find(id)).filter((n): n is AgentNode => n !== null);
      if (members.length < 2) {
        ctx.skip('group: fewer than two elements found');
        return false;
      }
      const groupId = ctx.newId();
      for (const node of members) node.data.groupId = groupId;
      return true;
    }
    case 'layer': {
      const i = ctx.findIndex(String(a.id));
      if (i < 0) return missing(a.id);
      const [node] = ctx.page.nodes.splice(i, 1);
      if (a.to === 'back') ctx.page.nodes.unshift(node);
      else ctx.page.nodes.push(node);
      return true;
    }
    case 'annotate': {
      const node = find(a.id);
      if (!node) return missing(a.id);
      const box = boxOf(ctx, node);
      if (!box) {
        ctx.skip('annotate: nothing to mark');
        return false;
      }
      const color = typeof a.color === 'string' ? a.color : '#dc2626';
      const kind = String(a.kind);
      const mk = (type: string, position: { x: number; y: number }, data: Record<string, unknown>): void => {
        ctx.page.nodes.push({ id: ctx.newId(), type, position, data: { ...data, annotation: kind, type } });
      };
      if (kind === 'underline') {
        mk('shape', { x: box.x, y: box.y + box.h + 6 }, { shapeType: 'rectangle', color, width: box.w, height: 6, label: '' });
      } else if (kind === 'circle') {
        const pad = 18;
        mk('shape', { x: box.x - pad, y: box.y - pad }, { shapeType: 'ellipse', color, width: box.w + 2 * pad, height: box.h + 2 * pad, label: '', outline: true });
      } else if (kind === 'box') {
        const pad = 12;
        mk('shape', { x: box.x - pad, y: box.y - pad }, { shapeType: 'rectangle', color, width: box.w + 2 * pad, height: box.h + 2 * pad, label: '', outline: true });
      } else if (kind === 'bracket') {
        mk('shape', { x: box.x - 16, y: box.y }, { shapeType: 'rectangle', color, width: 6, height: box.h, label: '' });
      } else if (kind === 'arrow') {
        const y = box.y + box.h / 2;
        const x2 = box.x + box.w + 14;
        const x1 = x2 + 90;
        ctx.page.nodes.push({
          id: ctx.newId(),
          type: 'arrow',
          position: { x: x1, y },
          data: { points: [{ x: 0, y: 0 }, { x: x2 - x1, y: 0 }], color, strokeWidth: 3, type: 'arrow', annotation: kind },
        });
      } else {
        ctx.skip(`annotate: unknown kind ${kind}`);
        return false;
      }
      return true;
    }
    case 'clearRegion': {
      if (typeof a.region !== 'string') {
        ctx.skip('clearRegion: no region given');
        return false;
      }
      const area = regionRect(a.region as Parameters<typeof regionRect>[0], []);
      const keys = new Map<string, Rect>();
      for (const node of ctx.page.nodes) {
        const key = groupKey(node);
        const r = ctx.rectOf(node);
        if (!r) continue;
        const prev = keys.get(key);
        keys.set(key, prev ? (unionRect([prev, r]) as Rect) : r);
      }
      const chosen = [...keys.entries()]
        .filter(([, r]) => insideRect(r, area))
        .slice(0, CLEAR_REGION_MAX_GROUPS)
        .map(([key]) => key);
      if (chosen.length === 0) {
        ctx.skip(`clearRegion: nothing inside ${a.region}`);
        return false;
      }
      const doomed = new Set(chosen);
      ctx.page.nodes = ctx.page.nodes.filter((n) => !doomed.has(groupKey(n)));
      const alive = new Set(ctx.page.nodes.map((n) => n.id));
      ctx.page.edges = ctx.page.edges.filter((e) => alive.has(e.source) && alive.has(e.target));
      return true;
    }
    default:
      ctx.skip(`unknown action ${a.type}`);
      return false;
  }
}
