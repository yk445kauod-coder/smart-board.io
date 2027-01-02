import { findMath } from './math';
import { normalizeRichSource } from './normalize';
import { detectFormat, resolveFormat, type RichFormat } from './format';

const SYMBOLS: Record<string, string> = {
  alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', theta: 'θ', lambda: 'λ', mu: 'μ', pi: 'π',
  sigma: 'σ', omega: 'ω', Delta: 'Δ', Sigma: 'Σ', Omega: 'Ω',
  to: '→', rightarrow: '→', leftarrow: '←', Rightarrow: '⇒', leftrightarrow: '↔', rightleftharpoons: '⇌',
  times: '×', cdot: '·', div: '÷', pm: '±', le: '≤', leq: '≤', ge: '≥', geq: '≥', neq: '≠', approx: '≈',
  infty: '∞', sum: 'Σ', int: '∫', partial: '∂', nabla: '∇', degree: '°', circ: '°',
};

const SUPERSCRIPT: Record<string, string> = {
  '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '+': '⁺', '-': '⁻',
};
const SUBSCRIPT: Record<string, string> = {
  '0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄', '5': '₅', '6': '₆', '7': '₇', '8': '₈', '9': '₉', '+': '₊', '-': '₋',
};

function script(value: string, table: Record<string, string>, marker: string): string {
  const chars = Array.from(value);
  if (chars.every((char) => table[char])) return chars.map((char) => table[char]).join('');
  return `${marker}(${value})`;
}

/** Reads a formula as plain text. It is an approximation for export, not a typeset result. */
export function latexToText(tex: string): string {
  let out = tex
    .replace(/\\(left|right|,|;|!|quad|qquad)/g, ' ')
    .replace(/\\ce\{([^}]*)\}/g, (_whole, chem: string) => chem.replace(/(\d+)/g, (digits) => script(digits, SUBSCRIPT, '_')))
    .replace(/\\text\{([^}]*)\}/g, '$1')
    .replace(/\\(?:mathrm|mathbf|textbf|operatorname)\{([^}]*)\}/g, '$1')
    .replace(/\\frac\{([^{}]*)\}\{([^{}]*)\}/g, '($1)/($2)')
    .replace(/\\sqrt\{([^{}]*)\}/g, '√($1)')
    .replace(/\\overline\{([^{}]*)\}/g, '$1̅')
    .replace(/\\[a-zA-Z]+/g, (command) => SYMBOLS[command.slice(1)] ?? '')
    .replace(/\^\{([^{}]*)\}/g, (_whole, value: string) => script(value, SUPERSCRIPT, '^'))
    .replace(/\^(\w)/g, (_whole, value: string) => script(value, SUPERSCRIPT, '^'))
    .replace(/_\{([^{}]*)\}/g, (_whole, value: string) => script(value, SUBSCRIPT, '_'))
    .replace(/_(\w)/g, (_whole, value: string) => script(value, SUBSCRIPT, '_'));
  out = out.replace(/[{}]/g, '').replace(/\s+/g, ' ');
  return out.trim();
}

/** Markdown syntax removed, leaving the words, list bullets and table cells in order. */
export function markdownToText(source: string): string {
  return source
    .replace(/```[^\n]*\n?/g, '')
    .split('\n')
    .map((line) => line
      .replace(/^\s{0,3}#{1,6}\s+/, '')
      .replace(/^\s*>\s?/, '')
      .replace(/^\s*[-*+]\s+\[[ xX]\]\s+/, '• ')
      .replace(/^\s*[-*+]\s+/, '• ')
      .replace(/^\s*\d{1,3}[.)]\s+/, (marker) => marker.trim() + ' ')
      .replace(/^\s*\|?[\s:|-]+\|?\s*$/, '')
      .replace(/\|/g, '  ')
      .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/(\*\*|__|~~)(.+?)\1/g, '$2')
      .replace(/(^|[^*])\*([^*\n]+)\*/g, '$1$2')
      .replace(/`([^`]*)`/g, '$1'))
    .filter((line, index, lines) => line !== '' || (index > 0 && lines[index - 1] !== ''))
    .join('\n');
}

/** Text for SVG and other vector exports: math becomes readable text, Markdown syntax is removed. */
export function richToPlainText(source: string, requested?: unknown): string {
  const text = normalizeRichSource(source);
  const format: RichFormat = resolveFormat(text, requested);
  if (format === 'plain') return text;
  if (format === 'markdown') {
    let out = '';
    let last = 0;
    for (const span of findMath(text)) {
      out += markdownToText(text.slice(last, span.start)) + latexToText(span.tex);
      last = span.end;
    }
    return out + markdownToText(text.slice(last));
  }
  let out = '';
  let last = 0;
  for (const span of findMath(text)) {
    out += text.slice(last, span.start) + latexToText(span.tex);
    last = span.end;
  }
  const rest = text.slice(last);
  if (findMath(text).length === 0 && detectFormat(text) === 'latex') return latexToText(text);
  return out + rest;
}
