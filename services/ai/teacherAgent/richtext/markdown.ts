import { Marked } from 'marked';
import { escapeHtml } from './format';
import { findMath, mathHtml, mathStepsHtml, type KatexLike } from './math';

const SAFE_LINK = /^(https?:\/\/|mailto:)/i;
const SAFE_IMAGE = /^(https:\/\/|data:image\/(png|jpe?g|gif|webp);base64,)/i;

export function safeHref(href: string): string | null {
  const value = href.trim();
  return SAFE_LINK.test(value) ? value : null;
}

export function safeImageSrc(src: string): string | null {
  const value = src.trim();
  return SAFE_IMAGE.test(value) && !/\s/.test(value) ? value : null;
}

const KEYWORDS = new Set([
  'and', 'as', 'async', 'await', 'break', 'case', 'catch', 'class', 'const', 'continue', 'def', 'default',
  'elif', 'else', 'except', 'export', 'finally', 'for', 'from', 'function', 'if', 'import', 'in', 'lambda',
  'let', 'new', 'not', 'or', 'pass', 'raise', 'return', 'switch', 'throw', 'try', 'var', 'while', 'with',
  'yield', 'True', 'False', 'None', 'null', 'true', 'false', 'SELECT', 'FROM', 'WHERE', 'INSERT', 'INTO',
  'VALUES', 'CREATE', 'TABLE', 'AND', 'OR', 'NOT', 'JOIN', 'ORDER', 'BY', 'GROUP', 'LIMIT', 'UPDATE', 'SET',
  'DELETE', 'int', 'float', 'double', 'char', 'void', 'public', 'private', 'static', 'struct',
]);

const TOKEN = /(\/\/[^\n]*|\/\*[\s\S]*?\*\/|#[^\n]*|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|\b\d+(?:\.\d+)?\b|[A-Za-z_][A-Za-z0-9_]*)/g;

/** Light syntax colouring for code blocks. All text is escaped; only known token kinds get a class. */
export function highlightCode(code: string): string {
  let out = '';
  let last = 0;
  for (const match of code.matchAll(TOKEN)) {
    const index = match.index ?? 0;
    const token = match[0];
    out += escapeHtml(code.slice(last, index));
    const kind = /^(\/\/|\/\*|#)/.test(token) ? 'tok-com'
      : /^["']/.test(token) ? 'tok-str'
        : /^\d/.test(token) ? 'tok-num'
          : KEYWORDS.has(token) ? 'tok-kw' : '';
    out += kind ? `<span class="${kind}">${escapeHtml(token)}</span>` : escapeHtml(token);
    last = index + token.length;
  }
  return out + escapeHtml(code.slice(last));
}

const parser = new Marked({
  gfm: true,
  breaks: true,
  renderer: {
    html({ text }: { text: string }) {
      return escapeHtml(text);
    },
    codespan({ text }: { text: string }) {
      return `<code>${escapeHtml(text)}</code>`;
    },
    code({ text, lang }: { text: string; lang?: string }) {
      const language = (lang ?? '').trim().split(/\s+/)[0].toLowerCase().replace(/[^a-z0-9+#-]/g, '');
      return `<pre class="tr-code" dir="ltr"><code class="language-${language}">${highlightCode(text)}</code></pre>`;
    },
    link({ href, title, tokens }: { href: string; title?: string | null; tokens: never[] }) {
      const inner = this.parser.parseInline(tokens);
      const url = safeHref(href);
      if (!url) return inner;
      const titleAttr = title ? ` title="${escapeHtml(title)}"` : '';
      return `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer nofollow"${titleAttr}>${inner}</a>`;
    },
    image({ href, title, text }: { href: string; title?: string | null; text: string }) {
      const url = safeImageSrc(href);
      if (!url) return `<span class="tr-blocked-image">${escapeHtml(text || 'صورة')}</span>`;
      const titleAttr = title ? ` title="${escapeHtml(title)}"` : '';
      return `<img src="${escapeHtml(url)}" alt="${escapeHtml(text)}"${titleAttr} loading="lazy" referrerpolicy="no-referrer" />`;
    },
  },
} as never);

const CODE_SPLIT = /(```[\s\S]*?```|`[^`\n]+`)/;
const SLOT = (index: number): string => `QMATHQ${index}Q`;

/** Replaces each formula outside code with a placeholder, so Markdown never reads the TeX. */
function maskMath(source: string, katex: KatexLike, slots: string[]): string {
  return source
    .split(CODE_SPLIT)
    .map((part, index) => {
      if (index % 2 === 1) return part;
      let out = '';
      let last = 0;
      for (const span of findMath(part)) {
        out += part.slice(last, span.start);
        slots.push(span.display ? mathStepsHtml(katex, span.tex) : mathHtml(katex, span.tex, false));
        out += SLOT(slots.length - 1);
        last = span.end;
      }
      return out + part.slice(last);
    })
    .join('');
}

/** Markdown with math: parse, add a direction to each block, sanitise, then put the formulas back. */
export function markdownToHtml(source: string, katex: KatexLike, sanitize: (html: string) => string): string {
  const slots: string[] = [];
  // Bidi isolation marks inserted around Latin runs would hide a leading "- [x]" from the parser, so they go first.
  const masked = maskMath(source.replace(/[\u2066-\u2069]/g, ''), katex, slots);
  const raw = parser.parse(masked, { async: false }) as string;
  // Task-list boxes become plain spans that CSS draws, so no form control reaches the board.
  const boxed = raw.replace(/<input\b[^>]*type="checkbox"[^>]*>/g, (tag) => (/\bchecked\b/.test(tag) ? '<span class="tr-task tr-task-done"></span>' : '<span class="tr-task"></span>'));
  const directed = boxed.replace(/<(p|h[1-6]|li|blockquote|td|th)>/g, '<$1 dir="auto">');
  const safe = sanitize(directed);
  return safe.replace(/QMATHQ(\d+)Q/g, (_whole, index: string) => slots[Number(index)] ?? '');
}
