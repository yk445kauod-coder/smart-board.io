/**
 * Phone lesson column. The executor lays a lesson out at desktop widths (cards up to about 1,500 board units),
 * but a phone page is one column (see layout.ts). After a batch, the nodes this batch wrote that run past the
 * column edge are narrowed to the column, and any that then collide with another block are moved down below it.
 * Nodes from earlier batches are never moved; they only count as obstacles. Font sizes are never changed:
 * text wraps more and the page grows taller instead.
 */
import { PLACE_GAP, collides, slideMargin, slideSize, type Rect } from './layout';
import type { AgentNode } from './executor';

export type RectOf = (node: AgentNode) => Rect | null;

interface Unit {
  members: AgentNode[];
  movable: boolean;
}

function unionOf(members: AgentNode[], rectOf: RectOf): Rect | null {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const n of members) {
    const r = rectOf(n);
    if (!r) continue;
    x0 = Math.min(x0, r.x);
    y0 = Math.min(y0, r.y);
    x1 = Math.max(x1, r.x + r.w);
    y1 = Math.max(y1, r.y + r.h);
  }
  if (x0 === Infinity) return null;
  return { x: x0, y: y0, w: Math.max(1, x1 - x0), h: Math.max(1, y1 - y0) };
}

/** Group the nodes into units: a card group moves as one, a single element on its own. */
function unitsOf(nodes: AgentNode[], movable: Set<AgentNode>): Unit[] {
  const byKey = new Map<string, Unit>();
  nodes.forEach((n, i) => {
    const group = n.data.groupId;
    const key = typeof group === 'string' ? `g:${group}` : `n:${i}`;
    const unit = byKey.get(key) ?? { members: [], movable: false };
    unit.members.push(n);
    if (movable.has(n)) unit.movable = true;
    byKey.set(key, unit);
  });
  return [...byKey.values()];
}

/**
 * Fit the given nodes to the phone column, in place. `movable` is the set of nodes this batch wrote; every other
 * node is left where it is and only blocks movement. Members of a group keep their layout relative to each other.
 * A unit wider than the column is scaled in width (its font stays the same); a unit that sticks out of one edge
 * is moved inside. A movable unit that then collides with another unit is moved down below it.
 */
export function fitNodesToColumn(nodes: AgentNode[], rectOf: RectOf, movable: Set<AgentNode> = new Set(nodes)): void {
  const m = slideMargin();
  const left = m;
  const right = slideSize().w - m;
  const colW = right - left;
  const units = unitsOf(nodes, movable).filter((u) => unionOf(u.members, rectOf) !== null);

  for (const unit of units) {
    if (!unit.movable) continue;
    const box = unionOf(unit.members, rectOf);
    if (!box) continue;
    if (box.w > colW) {
      const s = colW / box.w;
      for (const n of unit.members) {
        const r = rectOf(n);
        if (!r) continue;
        n.position.x = left + (r.x - box.x) * s;
        n.data.width = r.w * s;
      }
    } else {
      const dx = box.x < left ? left - box.x : box.x + box.w > right ? right - (box.x + box.w) : 0;
      if (dx !== 0) for (const n of unit.members) n.position.x += dx;
    }
  }

  // Stack the movable units that collide with something, in reading order. Each is moved below the block it hits.
  const order = units.filter((u) => u.movable).sort((a, b) => {
    const ba = unionOf(a.members, rectOf)!;
    const bb = unionOf(b.members, rectOf)!;
    return ba.y - bb.y || ba.x - bb.x;
  });
  for (const unit of order) {
    for (let guard = 0; guard < units.length + 1; guard += 1) {
      const box = unionOf(unit.members, rectOf);
      if (!box) break;
      let hit: Rect | null = null;
      for (const other of units) {
        if (other === unit) continue;
        const ob = unionOf(other.members, rectOf);
        if (ob && collides(box, ob, PLACE_GAP)) {
          hit = ob;
          break;
        }
      }
      if (!hit) break;
      const dy = hit.y + hit.h + PLACE_GAP - box.y;
      for (const n of unit.members) n.position.y += dy;
    }
  }
}
