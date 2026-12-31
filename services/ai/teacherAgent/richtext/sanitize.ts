import DOMPurify from 'dompurify';
import { safeHref, safeImageSrc } from './markdown';

const TAGS = [
  'a', 'b', 'blockquote', 'br', 'code', 'del', 'div', 'em', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'hr', 'i',
  'img', 'input', 'kbd', 'li', 'mark', 'ol', 'p', 'pre', 's', 'span', 'strong', 'sub', 'sup', 'table',
  'tbody', 'td', 'th', 'thead', 'tr', 'u', 'ul',
];

const ATTRS = [
  'align', 'alt', 'checked', 'class', 'colspan', 'dir', 'disabled', 'href', 'loading', 'referrerpolicy',
  'rel', 'rowspan', 'src', 'start', 'target', 'title', 'type',
];

type Purifier = {
  sanitize(html: string, config: Record<string, unknown>): string;
  addHook(name: string, hook: (node: Element, data: { attrName: string; attrValue: string; keepAttr: boolean }) => void): void;
};

let purifier: Purifier | null = null;

function instance(): Purifier {
  if (purifier) return purifier;
  const created = (DOMPurify as unknown as (win: Window) => Purifier)(window);
  created.addHook('uponSanitizeAttribute', (_node, data) => {
    if (data.attrName === 'href' && !safeHref(data.attrValue)) data.keepAttr = false;
    if (data.attrName === 'src' && !safeImageSrc(data.attrValue)) data.keepAttr = false;
    if (data.attrName === 'target' && data.attrValue !== '_blank') data.keepAttr = false;
  });
  created.addHook('afterSanitizeAttributes', (node) => {
    if (node.nodeName === 'A') {
      node.setAttribute('target', '_blank');
      node.setAttribute('rel', 'noopener noreferrer nofollow');
    }
    if (node.nodeName === 'INPUT' && node.getAttribute('type') !== 'checkbox') node.remove();
  });
  purifier = created;
  return created;
}

/** Strict allow-list for Markdown output. No scripts, styles, SVG, forms, event handlers or unsafe URLs. */
export function sanitizeRichHtml(html: string): string {
  // Without a DOM the purifier would pass input through unchanged, so fall back to dropping every tag.
  if (typeof window === 'undefined') return html.replace(/<[^>]*>/g, '');
  return instance().sanitize(html, {
    ALLOWED_TAGS: TAGS,
    ALLOWED_ATTR: ATTRS,
    FORBID_TAGS: ['script', 'style', 'svg', 'math', 'iframe', 'object', 'embed', 'form', 'base', 'meta', 'link', 'template'],
    FORBID_ATTR: ['style'],
    ALLOW_DATA_ATTR: false,
  });
}
