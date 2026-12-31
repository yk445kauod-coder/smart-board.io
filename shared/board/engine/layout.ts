import type { Pt } from '../geometry';

export interface TreeOptions {
  /** Horizontal distance between sibling leaves. */
  gapX?: number;
  /** Vertical distance between levels. */
  gapY?: number;
  origin?: Pt;
}

export interface Edge {
  from: string;
  to: string;
}

/**
 * Tree layout from a root. Leaves get consecutive slots, each parent sits over the
 * middle of its children, and each level is one row lower. Nodes not reachable from
 * the root are left out of the result.
 */
export function treeLayout(root: string, edges: readonly Edge[], opts: TreeOptions = {}): Map<string, Pt> {
  const gapX = opts.gapX ?? 180;
  const gapY = opts.gapY ?? 120;
  const origin = opts.origin ?? { x: 0, y: 0 };
  const children = new Map<string, string[]>();
  for (const e of edges) {
    const list = children.get(e.from) ?? [];
    list.push(e.to);
    children.set(e.from, list);
  }
  const depth = new Map<string, number>();
  const slot = new Map<string, number>();
  const visited = new Set<string>();
  let next = 0;
  const place = (id: string, level: number): number => {
    visited.add(id);
    depth.set(id, level);
    const kids = (children.get(id) ?? []).filter((k) => !visited.has(k));
    if (kids.length === 0) {
      const s = next;
      next += 1;
      slot.set(id, s);
      return s;
    }
    const slots = kids.map((k) => place(k, level + 1));
    const s = (Math.min(...slots) + Math.max(...slots)) / 2;
    slot.set(id, s);
    return s;
  };
  place(root, 0);
  const out = new Map<string, Pt>();
  for (const [id, s] of slot) {
    out.set(id, { x: origin.x + s * gapX, y: origin.y + (depth.get(id) ?? 0) * gapY });
  }
  return out;
}
