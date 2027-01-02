/**
 * Step-by-step equation reveal. Pure helpers first (no DOM at import time), then a small controller
 * that motion and swarm layers can drive: next(), reset(), showAll(), or play with a timer.
 */

export interface EquationParts {
  /** The aligned-style environment name when the source had one (aligned, align*, gather, split). */
  env: string | null;
  /** Each line of the equation, in reading order, without the environment wrapper. */
  parts: string[];
}

const ENVIRONMENT = /^\\begin\{(aligned|align\*?|gather\*?|split)\}([\s\S]*)\\end\{\1\}$/;

/** Splits at top-level line breaks (\\), outside braces. A spacing argument like \\[6pt] is dropped. */
function topLevelLines(body: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = '';
  for (let i = 0; i < body.length; i += 1) {
    const char = body[i];
    if (char === '{') depth += 1;
    else if (char === '}') depth = Math.max(0, depth - 1);
    if (char === '\\' && body[i + 1] === '\\' && depth === 0) {
      parts.push(current);
      current = '';
      i += 1;
      let j = i + 1;
      while (body[j] === ' ') j += 1;
      if (body[j] === '[') {
        const close = body.indexOf(']', j);
        if (close > 0) i = close;
      }
      continue;
    }
    current += char;
  }
  parts.push(current);
  return parts;
}

export function stepParts(tex: string): EquationParts {
  const source = tex.trim();
  const env = ENVIRONMENT.exec(source);
  const body = env ? (env[2] ?? '') : source;
  // Only an aligned-style environment has steps. A matrix or cases keeps its \\ row breaks, or it would be cut apart.
  const parts = (env ? topLevelLines(body) : [body]).map((part) => part.trim()).filter(Boolean);
  return { env: env ? (env[1] ?? null) : null, parts: parts.length ? parts : [source] };
}

const TOKEN = /\\[a-zA-Z]+|\d+(?:\.\d+)?|[A-Za-z]|\s+|[\s\S]/g;

function balanced(text: string): boolean {
  let depth = 0;
  for (const char of text) {
    if (char === '{') depth += 1;
    else if (char === '}') depth -= 1;
    if (depth < 0) return false;
  }
  return depth === 0;
}

/**
 * Wraps the part of the current step that differs from the previous step in \textcolor, so the changed term
 * stands out. Common leading and trailing tokens stay as they are. Unbalanced braces are left alone.
 */
export function highlightChange(previous: string, current: string, color = '#c2410c'): string {
  const before = Array.from(previous.matchAll(TOKEN), (match) => match[0]);
  const now = Array.from(current.matchAll(TOKEN));
  let head = 0;
  while (head < before.length && head < now.length && before[head] === now[head]?.[0]) head += 1;
  let tail = 0;
  while (
    tail < before.length - head
    && tail < now.length - head
    && before[before.length - 1 - tail] === now[now.length - 1 - tail]?.[0]
  ) tail += 1;
  const startIndex = now[head]?.index ?? current.length;
  const endToken = now[now.length - tail];
  const endIndex = tail === 0 ? current.length : (endToken?.index ?? current.length);
  const middle = current.slice(startIndex, endIndex);
  if (!middle.trim() || !balanced(middle)) return current;
  // An alignment mark (&) cannot sit inside a group, so each piece between the marks is coloured on its own.
  const coloured = middle
    .split('&')
    .map((piece) => (piece.trim() && balanced(piece) ? `\\textcolor{${color}}{${piece}}` : piece))
    .join('&');
  return `${current.slice(0, startIndex)}${coloured}${current.slice(endIndex)}`;
}

export interface StepReveal {
  readonly total: number;
  readonly shown: number;
  /** Shows the next step. Returns false when all steps are already shown. */
  next(): boolean;
  /** Hides every step again. */
  reset(): void;
  /** Shows every step at once. */
  showAll(): void;
}

export interface StepRevealOptions {
  onStep?: (index: number) => void;
}

/** Controls the `.tr-step` elements inside a rendered equation. Steps appear one at a time, in order. */
export function createStepReveal(root: ParentNode, options: StepRevealOptions = {}): StepReveal {
  const steps = Array.from(root.querySelectorAll<HTMLElement>('.tr-step'));
  let shown = 0;
  const paint = (): void => {
    steps.forEach((element, index) => {
      element.classList.toggle('tr-step-hidden', index >= shown);
      element.classList.toggle('tr-step-active', index === shown - 1);
    });
  };
  paint();
  return {
    get total() {
      return steps.length;
    },
    get shown() {
      return shown;
    },
    next() {
      if (shown >= steps.length) return false;
      shown += 1;
      paint();
      options.onStep?.(shown - 1);
      return true;
    },
    reset() {
      shown = 0;
      paint();
    },
    showAll() {
      shown = steps.length;
      paint();
    },
  };
}

/** Reveals all steps on a timer. With reduced motion on, shows them all at once. Resolves when done. */
export async function playEquationSteps(root: ParentNode, intervalMs = 900): Promise<void> {
  const reveal = createStepReveal(root);
  const reduced = typeof window !== 'undefined'
    && typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduced) {
    reveal.showAll();
    return;
  }
  while (reveal.next()) {
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }
}
