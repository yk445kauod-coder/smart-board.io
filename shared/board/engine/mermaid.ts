import type { Box, Pt } from '../geometry';
import type { BoardElement } from '../model';
import { routeBetween } from './connectors';
import { treeLayout } from './layout';

/**
 * A small Mermaid flowchart reader: `graph` or `flowchart` header, TD/LR direction,
 * `A[rect]`, `B(round)`, `C{diamond}` nodes, `-->` and `---` links with optional
 * `|label|`, and chains like `A --> B --> C`. Anything else in the text is skipped.
 */

export interface FlowNode {
  id: string;
  label: string;
  shape: 'rect' | 'round-rect' | 'diamond';
}

export interface FlowEdge {
  from: string;
  to: string;
  label?: string;
}

export interface FlowGraph {
  direction: 'TD' | 'LR';
  nodes: FlowNode[];
  edges: FlowEdge[];
}

const MAX_NODES = 60;
const MAX_EDGES = 120;
const NODE_RE = /^([A-Za-z][\w-]*)\s*(?:\[(.+?)\]|\((.+?)\)|\{(.+?)\})?$/;
const SKIP_RE = /^(style|classDef|class|linkStyle|click|subgraph|end)\b/;

export function parseFlowchart(source: string): FlowGraph {
  const lines = source
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('%%'));
  const header = lines.shift() ?? '';
  const head = /^(graph|flowchart)\s*(TD|TB|LR|BT|RL)?/i.exec(header);
  if (!head) throw new Error('flowchart header missing');
  const dir = (head[2] ?? 'TD').toUpperCase();
  const direction: 'TD' | 'LR' = dir === 'LR' || dir === 'RL' ? 'LR' : 'TD';

  const nodes = new Map<string, FlowNode>();
  const edges: FlowEdge[] = [];

  const declare = (token: string): string | null => {
    const mm = NODE_RE.exec(token.trim());
    if (!mm || !mm[1]) return null;
    const id = mm[1];
    const explicit = mm[2] ?? mm[3] ?? mm[4];
    const label = (explicit ?? id).replace(/^"(.*)"$/, '$1').slice(0, 120);
    const shape: FlowNode['shape'] = mm[4] !== undefined ? 'diamond' : mm[3] !== undefined ? 'round-rect' : 'rect';
    if (!nodes.has(id) || explicit !== undefined) {
      if (!nodes.has(id) && nodes.size >= MAX_NODES) throw new Error('too many nodes');
      nodes.set(id, { id, label, shape });
    }
    return id;
  };

  for (const line of lines) {
    if (SKIP_RE.test(line)) continue;
    // split() with capture groups yields [node, arrow, label, node, arrow, label, node, ...]
    const parts = line.split(/\s*(-->|---)\s*(?:\|([^|]*)\|\s*)?/);
    let prev: string | null = null;
    for (let i = 0; i < parts.length; i += 3) {
      const token = parts[i];
      if (token === undefined) break;
      const id = declare(token);
      if (!id) {
        prev = null;
        break;
      }
      if (prev !== null) {
        if (edges.length >= MAX_EDGES) throw new Error('too many links');
        const label = parts[i - 1]?.trim();
        edges.push({ from: prev, to: id, ...(label ? { label: label.slice(0, 120) } : {}) });
      }
      prev = id;
    }
  }
  if (nodes.size === 0) throw new Error('no nodes found');
  return { direction, nodes: [...nodes.values()], edges };
}

const NODE_W = 160;
const NODE_H = 70;

/** Converts a parsed graph into board elements: shapes with text, and bound connectors. */
export function flowchartToElements(graph: FlowGraph, origin: Pt, prefix: string): BoardElement[] {
  const root = graph.nodes[0]?.id;
  if (!root) return [];
  const laid = treeLayout(root, graph.edges, { gapX: 200, gapY: 200 });
  const boxes = new Map<string, Box>();
  let spare = 0;
  const bottom = Math.max(0, ...[...laid.values()].map((p) => p.y)) + 200;
  for (const node of graph.nodes) {
    const p = laid.get(node.id) ?? { x: (spare += 1) * 200, y: bottom };
    const q = graph.direction === 'LR' ? { x: p.y, y: p.x } : p;
    boxes.set(node.id, { x: origin.x + q.x - NODE_W / 2, y: origin.y + q.y, w: NODE_W, h: NODE_H });
  }

  const shapes: BoardElement[] = graph.nodes.map((node) => {
    const b = boxes.get(node.id) ?? { x: origin.x, y: origin.y, w: NODE_W, h: NODE_H };
    const shape = node.shape === 'diamond' ? 'diamond' : node.shape === 'round-rect' ? 'pill' : 'rect';
    return {
      id: `${prefix}-n-${node.id}`,
      kind: 'shape',
      shape,
      x: b.x,
      y: b.y,
      w: b.w,
      h: b.h,
      color: '#1e293b',
      fill: '#ffffff',
      strokeWidth: 3,
      label: node.label,
    };
  });

  const links: BoardElement[] = [];
  graph.edges.forEach((edge, i) => {
    const a = boxes.get(edge.from);
    const b = boxes.get(edge.to);
    if (!a || !b) return;
    const pts = routeBetween(a, b, 'orthogonal');
    const first = pts[0];
    const last = pts[pts.length - 1];
    if (!first || !last) return;
    links.push({
      id: `${prefix}-e-${i}`,
      kind: 'line',
      x1: first.x,
      y1: first.y,
      x2: last.x,
      y2: last.y,
      color: '#334155',
      strokeWidth: 3,
      arrow: true,
      fromId: `${prefix}-n-${edge.from}`,
      toId: `${prefix}-n-${edge.to}`,
      route: 'orthogonal',
      ...(edge.label ? { label: edge.label } : {}),
    });
  });
  return [...links, ...shapes];
}
