import { C, FONT_AR, FONT_MATH } from './palette';
import { at, esc, fade, fsz, hasAr, num, panel, rr, svgDoc, tx } from './svgKit';

/**
 * Own maths layout (no network, no fonts to ship). Reads a small TeX subset:
 * \frac, \sqrt, ^ and _ (powers, subscripts, chemistry), \times \div \cdot \rightarrow,
 * \le \ge \neq \pi \theta \degree, and \text{...}. Each piece is measured, then drawn
 * at its own baseline, so fractions, roots and scripts never overlap their neighbours.
 */

type Node =
  | { k: 't'; s: string; txt?: boolean }
  | { k: 'sp' }
  | { k: 'frac'; num: Node[]; den: Node[] }
  | { k: 'sqrt'; body: Node[] }
  | { k: 'sc'; base: Node[]; sup?: Node[]; sub?: Node[] };

export interface MathBox {
  w: number;
  a: number;
  d: number;
  svg: string;
}

const SYMBOLS: Record<string, string> = {
  times: '×', div: '÷', cdot: '·', pm: '±', mp: '∓',
  rightarrow: '→', to: '→', leftarrow: '←', Rightarrow: '⇒', leftrightarrow: '↔', rightleftharpoons: '⇌',
  le: '≤', leq: '≤', ge: '≥', geq: '≥', neq: '≠', approx: '≈', equiv: '≡', infty: '∞',
  pi: 'π', theta: 'θ', alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', Delta: 'Δ', lambda: 'λ', mu: 'μ',
  sigma: 'σ', omega: 'ω', Omega: 'Ω', sum: 'Σ', degree: '°', circ: '°', angle: '∠', perp: '⊥',
  triangle: '△', ldots: '…', cdots: '⋯', dots: '…', '%': '%', $: '$', '&': '&', '#': '#', '{': '{', '}': '}', '|': '|',
  left: '', right: '', mathrm: '', text: '',
};

const OPS = new Set(['+', '-', '=', '<', '>', '≤', '≥', '≠', '≈', '×', '÷', '·', '±', '→', '←', '⇒', '↔', '⇌', '≡', '−']);
const ARROWS = /[→←⇒↔⇌]/;

const readCommand = (src: string, i: number): { name: string; next: number } => {
  const m = /^\\([a-zA-Z]+|[\s\S])/.exec(src.slice(i, i + 40));
  if (!m) return { name: '', next: i + 1 };
  return { name: m[1], next: i + m[0].length };
};

const symbolNode = (name: string): Node => ({ k: 't', s: SYMBOLS[name] ?? name });

function parseArg(src: string, i: number): { nodes: Node[]; next: number } {
  if (i >= src.length) return { nodes: [], next: i };
  if (src[i] === '{') {
    const r = parseSeq(src, i + 1, true);
    return { nodes: r.nodes, next: r.next };
  }
  if (src[i] === '\\') {
    const c = readCommand(src, i);
    return { nodes: [symbolNode(c.name)], next: c.next };
  }
  return { nodes: [{ k: 't', s: src[i] }], next: i + 1 };
}

const plain = (nodes: Node[]): string => nodes.map((n) => (n.k === 't' ? n.s : n.k === 'sp' ? ' ' : '')).join('');

function parseSeq(src: string, start: number, closing: boolean): { nodes: Node[]; next: number } {
  const out: Node[] = [];
  let i = start;
  while (i < src.length) {
    const ch = src[i];
    if (ch === '}') {
      i += 1;
      if (closing) return { nodes: out, next: i };
      continue;
    }
    if (ch === '{') {
      const r = parseSeq(src, i + 1, true);
      out.push(...r.nodes);
      i = r.next;
      continue;
    }
    if (ch === ' ') { out.push({ k: 'sp' }); i += 1; continue; }
    if (ch === '^' || ch === '_') {
      const arg = parseArg(src, i + 1);
      i = arg.next;
      const last = out[out.length - 1];
      if (last && last.k === 'sc' && (ch === '^' ? !last.sup : !last.sub)) {
        if (ch === '^') last.sup = arg.nodes;
        else last.sub = arg.nodes;
      } else {
        const base: Node[] = last && last.k !== 'sp' ? [out.pop() as Node] : [];
        out.push({ k: 'sc', base, sup: ch === '^' ? arg.nodes : undefined, sub: ch === '_' ? arg.nodes : undefined });
      }
      continue;
    }
    if (ch === '\\') {
      const c = readCommand(src, i);
      i = c.next;
      if (c.name === 'frac' || c.name === 'dfrac') {
        const a = parseArg(src, i);
        const b = parseArg(src, a.next);
        out.push({ k: 'frac', num: a.nodes, den: b.nodes });
        i = b.next;
        continue;
      }
      if (c.name === 'sqrt') {
        const a = parseArg(src, i);
        out.push({ k: 'sqrt', body: a.nodes });
        i = a.next;
        continue;
      }
      if (c.name === 'text' || c.name === 'mathrm' || c.name === 'textbf') {
        const a = parseArg(src, i);
        out.push({ k: 't', s: plain(a.nodes), txt: true });
        i = a.next;
        continue;
      }
      if (c.name === ',' || c.name === ';' || c.name === '!') {
        if (c.name !== '!') out.push({ k: 'sp' });
        continue;
      }
      if (c.name === 'left' || c.name === 'right') continue;
      out.push(symbolNode(c.name));
      continue;
    }
    out.push({ k: 't', s: ch });
    i += 1;
  }
  return { nodes: out, next: i };
}

function seq(nodes: Node[], size: number, color: string): MathBox {
  let x = 0;
  let a = 0;
  let d = 0;
  let svg = '';
  for (const node of nodes) {
    const b = boxOf(node, size, color);
    if (b.svg) svg += `<g transform="translate(${num(x)} 0)">${b.svg}</g>`;
    x += b.w;
    a = Math.max(a, b.a);
    d = Math.max(d, b.d);
  }
  return { w: x, a, d, svg };
}

function boxOf(node: Node, size: number, color: string): MathBox {
  if (node.k === 'sp') return { w: size * 0.28, a: 0, d: 0, svg: '' };
  if (node.k === 't') {
    const s = node.s;
    if (!s) return { w: 0, a: 0, d: 0, svg: '' };
    const sz = fsz(size);
    const isOp = OPS.has(s);
    const pad = isOp ? sz * 0.22 : 0;
    const glyphs = Array.from(s).length;
    const per = node.txt ? sz * 0.56 : sz * 0.6;
    const w = (isOp ? sz * (ARROWS.test(s) ? 1.25 : 0.7) : glyphs * per) + 2 * pad;
    const font = node.txt && hasAr(s) ? FONT_AR : FONT_MATH;
    const italic = !node.txt && s.length === 1 && /[a-z]/.test(s);
    const svg = `<text x="${num(pad)}" y="0" font-family="${esc(font)}" font-size="${sz}" fill="${color}"${italic ? ' font-style="italic"' : ''}>${esc(s)}</text>`;
    return { w, a: sz * 0.74, d: sz * 0.24, svg };
  }
  if (node.k === 'frac') {
    const ns = size * 0.8;
    const nb = seq(node.num, ns, color);
    const db = seq(node.den, ns, color);
    const pad = size * 0.16;
    const w = Math.max(nb.w, db.w) + pad * 2;
    const axis = size * 0.3;
    const gap = size * 0.1;
    const yN = -(axis + gap + nb.d);
    const yD = -axis + gap + db.a;
    const svg = `<g transform="translate(${num((w - nb.w) / 2)} ${num(yN)})">${nb.svg}</g>`
      + `<g transform="translate(${num((w - db.w) / 2)} ${num(yD)})">${db.svg}</g>`
      + `<line x1="0" y1="${num(-axis)}" x2="${num(w)}" y2="${num(-axis)}" stroke="${color}" stroke-width="${num(Math.max(2, size * 0.06))}" stroke-linecap="round"/>`;
    return { w, a: axis + gap + nb.d + nb.a, d: Math.max(0, gap + db.a + db.d - axis), svg };
  }
  if (node.k === 'sqrt') {
    const cb = seq(node.body, size, color);
    const r = size * 0.55;
    const top = -(cb.a + size * 0.12);
    const bottom = cb.d + size * 0.14;
    const w = r + cb.w + size * 0.2;
    const stroke = Math.max(2, size * 0.055);
    const svg = `<path d="M 0 ${num((top + bottom) / 2)} L ${num(r * 0.3)} ${num(bottom)} L ${num(r)} ${num(top)} L ${num(w)} ${num(top)}" fill="none" stroke="${color}" stroke-width="${num(stroke)}" stroke-linejoin="round" stroke-linecap="round"/>`
      + `<g transform="translate(${num(r + size * 0.1)} 0)">${cb.svg}</g>`;
    return { w, a: -top, d: bottom, svg };
  }
  // Scripts: a superscript and/or subscript on the base.
  const base = seq(node.base, size, color);
  const ss = size * 0.62;
  const sup = node.sup ? seq(node.sup, ss, color) : null;
  const sub = node.sub ? seq(node.sub, ss, color) : null;
  const supY = -size * 0.42;
  const subY = size * 0.26;
  const x0 = base.w + size * 0.03;
  let svg = base.svg;
  if (sup) svg += `<g transform="translate(${num(x0)} ${num(supY)})">${sup.svg}</g>`;
  if (sub) svg += `<g transform="translate(${num(x0)} ${num(subY)})">${sub.svg}</g>`;
  const sw = Math.max(sup?.w ?? 0, sub?.w ?? 0);
  return {
    w: base.w + (sw > 0 ? sw + size * 0.06 : 0),
    a: Math.max(base.a, sup ? -supY + sup.a : 0),
    d: Math.max(base.d, sub ? subY + sub.d : 0),
    svg,
  };
}

/** Measure and draw one TeX-subset string at a font size. Baseline is y = 0, left edge x = 0. */
export function texBox(tex: string, size: number, color: string = C.ink): MathBox {
  return seq(parseSeq(tex, 0, false).nodes, size, color);
}

/** Largest size (down to 22) whose box fits the given width and height. */
export function fitTex(tex: string, maxW: number, maxH: number, max = 64): { size: number; box: MathBox } {
  for (let s = max; s >= 22; s -= 2) {
    const box = texBox(tex, s);
    if (box.w <= maxW && box.a + box.d <= maxH) return { size: s, box };
  }
  return { size: 22, box: texBox(tex, 22) };
}

/**
 * Split a step into top-level tokens: spaces and + - = < > separate tokens, and so do
 * the operator commands. Brace groups stay whole, so \frac{1}{2} is one token.
 */
export function splitTokens(tex: string): string[] {
  const out: string[] = [];
  let cur = '';
  let depth = 0;
  const flush = (): void => {
    if (cur.trim()) out.push(cur.trim());
    cur = '';
  };
  for (let i = 0; i < tex.length; i += 1) {
    const ch = tex[i];
    if (ch === '{') depth += 1;
    if (ch === '}') depth = Math.max(0, depth - 1);
    if (depth === 0 && ch === ' ') { flush(); continue; }
    if (depth === 0 && /[+\-=<>]/.test(ch)) { flush(); out.push(ch); continue; }
    if (depth === 0 && ch === '\\') {
      const c = readCommand(tex, i);
      if (['times', 'div', 'cdot', 'rightarrow', 'leftarrow', 'Rightarrow', 'le', 'ge', 'neq', 'approx', 'pm'].includes(c.name)) {
        flush();
        out.push(tex.slice(i, c.next));
        i = c.next - 1;
        continue;
      }
    }
    cur += ch;
  }
  flush();
  return out;
}

/** For each token of the new step: true when it is not in the previous step (an LCS diff). */
export function changedFlags(prev: string[] | null, cur: string[]): boolean[] {
  if (!prev) return cur.map(() => false);
  const m = prev.length;
  const n = cur.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i -= 1) {
    for (let j = n - 1; j >= 0; j -= 1) {
      dp[i][j] = prev[i] === cur[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const keep = cur.map(() => false);
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (prev[i] === cur[j]) { keep[j] = true; i += 1; j += 1; }
    else if (dp[i + 1][j] >= dp[i][j + 1]) i += 1;
    else j += 1;
  }
  return keep.map((k) => !k);
}

const PANEL_INSET = 40;

/** Formula card: one large formula, centred, with an optional caption. */
export function renderFormula(a: { tex: string; caption?: string }, box: { w: number; h: number }): string {
  const capH = a.caption ? 64 : 0;
  const { size, box: m } = fitTex(a.tex, box.w - 2 * PANEL_INSET - 40, box.h - 2 * PANEL_INSET - capH, 64);
  const cx = box.w / 2;
  const baseY = (box.h - capH) / 2 + (m.a - m.d) / 2;
  const formula = `<g transform="translate(${num(cx - m.w / 2)} ${num(baseY)})">${m.svg}</g>`;
  const caption = a.caption ? tx(box.w / 2, box.h - capH / 2 + 8, a.caption, { size: 24, fill: C.sub, weight: 700 }) : '';
  void size;
  return svgDoc(box.w, box.h, panel(box.w, box.h, C.indigo) + fade(formula, 0.2, 0.7, 14) + caption);
}

interface SolveRow {
  tokens: Array<{ box: MathBox; changed: boolean; x: number }>;
  width: number;
  a: number;
  d: number;
  note: string;
}

function layoutSolve(steps: string[], notes: string[], size: number): SolveRow[] {
  const rows: SolveRow[] = [];
  let prev: string[] | null = null;
  for (let i = 0; i < steps.length; i += 1) {
    const toks = splitTokens(steps[i]);
    const flags = changedFlags(prev, toks);
    prev = toks;
    const gap = size * 0.32;
    let x = 0;
    let a = 0;
    let d = 0;
    const tokens = toks.map((tk, j) => {
      const changed = flags[j];
      const box = texBox(tk, size, changed ? C.rose : C.ink);
      const item = { box, changed, x };
      x += box.w + gap;
      a = Math.max(a, box.a);
      d = Math.max(d, box.d);
      return item;
    });
    rows.push({ tokens, width: Math.max(0, x - gap), a, d, note: notes[i] ?? '' });
  }
  return rows;
}

const rowHeight = (row: SolveRow, size: number): number => row.a + row.d + size * 0.55 + (row.note ? size * 0.5 + 12 : 0);

/** Step-by-step solution: each line fades in in turn, and the terms that changed are highlighted. */
export function renderSolve(a: { title?: string; steps: string[]; notes: string[] }, box: { w: number; h: number }): string {
  const titleH = a.title ? 84 : 0;
  const badgeArea = 110;
  const maxRowW = box.w - 2 * PANEL_INSET - badgeArea;
  const maxH = box.h - titleH - 2 * PANEL_INSET;
  let size = 22;
  let rows: SolveRow[] = layoutSolve(a.steps, a.notes, 22);
  for (let s = 56; s >= 22; s -= 2) {
    const trial = layoutSolve(a.steps, a.notes, s);
    const widest = Math.max(0, ...trial.map((r) => r.width));
    const total = trial.reduce((sum, r) => sum + rowHeight(r, s), 0);
    if (widest <= maxRowW && total <= maxH) { size = s; rows = trial; break; }
  }
  let body = panel(box.w, box.h, C.indigo);
  if (a.title) body += tx(box.w / 2, 62, a.title, { size: 30, fill: C.indigo, weight: 800 });
  let top = titleH + PANEL_INSET;
  rows.forEach((row, i) => {
    const t = 0.5 + i * 1.3;
    const baseline = top + row.a;
    const x0 = (box.w - badgeArea / 2 - row.width) / 2;
    let rowSvg = '';
    row.tokens.forEach((tk) => {
      if (tk.changed) {
        rowSvg += fade(rr(x0 + tk.x - 10, baseline - tk.box.a - 8, tk.box.w + 20, tk.box.a + tk.box.d + 16, 14, C.amberLight), t + 0.9, 0.6);
      }
      rowSvg += `<g transform="translate(${num(x0 + tk.x)} ${num(baseline)})">${tk.box.svg}</g>`;
    });
    const badgeY = baseline - size * 0.3;
    const badgeSvg = `<circle cx="${num(box.w - PANEL_INSET - 34)}" cy="${num(badgeY)}" r="22" fill="${C.indigo}"/>`
      + tx(box.w - PANEL_INSET - 34, badgeY + 8, String(i + 1), { size: 22, fill: '#ffffff', weight: 800, latin: true });
    let noteSvg = '';
    if (row.note) {
      noteSvg = tx(box.w / 2 - badgeArea / 2, baseline + row.d + size * 0.7, row.note, { size: 22, fill: C.sub, weight: 600 });
    }
    body += fade(rowSvg + badgeSvg + noteSvg, t, 0.6, 12);
    top += rowHeight(row, size);
  });
  return svgDoc(box.w, box.h, body);
}

export { at };
