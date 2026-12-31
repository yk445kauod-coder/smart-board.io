import { boardFontStack } from '../../shared/board/fonts';
import { BOARD_HEIGHT, BOARD_WIDTH, type BoardDoc, type BoardElement, type BoardSlide } from '../../shared/board/model';
import { slideFileName, slidePages } from './exportSlides';
import { richToPlainText } from '../../services/ai/teacherAgent/richtext/plainText';

const FONT = 'IBM Plex Sans Arabic, Cairo, Tahoma, sans-serif';
const XML: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' };

function esc(value: string): string {
  return value.replace(/[&<>"']/g, (char) => XML[char] ?? char);
}

function num(value: number): string {
  return Number.isFinite(value) ? String(Math.round(value * 100) / 100) : '0';
}

function isRtl(text: string): boolean {
  return /[\u0600-\u06ff]/.test(text);
}

function wrap(text: string, width: number, fontSize: number): string[] {
  const limit = Math.max(4, Math.floor(width / (fontSize * 0.55)));
  const lines: string[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const words = raw.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push('');
      continue;
    }
    let line = '';
    for (const word of words) {
      const candidate = line ? `${line} ${word}` : word;
      if (candidate.length <= limit) {
        line = candidate;
      } else {
        if (line) lines.push(line);
        line = word.length > limit ? word.slice(0, limit) : word;
      }
    }
    if (line) lines.push(line);
  }
  return lines.length > 0 ? lines : [''];
}

function textBlock(
  text: string,
  x: number,
  y: number,
  width: number,
  fontSize: number,
  color: string,
  options: { bold?: boolean; align?: 'start' | 'middle' | 'end'; fontFamily?: string } = {},
): string {
  const lines = wrap(text, width, fontSize);
  const align = options.align ?? (isRtl(text) ? 'end' : 'start');
  const anchor = align === 'middle' ? 'middle' : align === 'end' ? 'end' : 'start';
  const textX = align === 'middle' ? x + width / 2 : align === 'end' ? x + width : x;
  const rtl = isRtl(text);
  const tspans = lines
    .map((line, index) => `<tspan x="${num(textX)}" dy="${index === 0 ? 0 : num(fontSize * 1.35)}">${esc(line)}</tspan>`)
    .join('');
  return `<text x="${num(textX)}" y="${num(y + fontSize)}" font-family="${esc(options.fontFamily ?? FONT)}" font-size="${num(fontSize)}" font-weight="${options.bold ? 700 : 400}" fill="${color}" text-anchor="${anchor}"${rtl ? ' direction="rtl" unicode-bidi="plaintext"' : ''}>${tspans}</text>`;
}

function card(x: number, y: number, w: number, h: number, fill: string, stroke: string, title: string, label: string): string {
  return [
    `<rect x="${num(x)}" y="${num(y)}" width="${num(w)}" height="${num(h)}" rx="14" fill="${fill}" stroke="${stroke}" stroke-width="2" />`,
    textBlock(title, x + 18, y + 18, Math.max(20, w - 36), 24, '#0f172a', { bold: true }),
    textBlock(label, x + 18, y + 58, Math.max(20, w - 36), 18, '#475569'),
  ].join('');
}

function arrowHead(x1: number, y1: number, x2: number, y2: number, color: string, strokeWidth: number): string {
  const angle = Math.atan2(y2 - y1, x2 - x1);
  const size = Math.max(10, strokeWidth * 4);
  const left = angle + Math.PI * 0.82;
  const right = angle - Math.PI * 0.82;
  const points = [
    `${num(x2)},${num(y2)}`,
    `${num(x2 + Math.cos(left) * size)},${num(y2 + Math.sin(left) * size)}`,
    `${num(x2 + Math.cos(right) * size)},${num(y2 + Math.sin(right) * size)}`,
  ].join(' ');
  return `<polygon points="${points}" fill="${color}" />`;
}

function safeImageHref(src: string): string | null {
  if (/^https:\/\//i.test(src) || /^data:image\/(png|jpe?g|gif|webp);base64,/i.test(src)) return src;
  return null;
}

function elementSvg(element: BoardElement): string {
  switch (element.kind) {
    case 'stroke': {
      const points = element.points.map((point) => `${num(point.x)},${num(point.y)}`).join(' ');
      const opacity = element.tool === 'highlighter' ? ' opacity="0.35"' : '';
      return `<polyline points="${points}" fill="none" stroke="${element.color}" stroke-width="${num(element.width)}" stroke-linecap="round" stroke-linejoin="round"${opacity} />`;
    }
    case 'text':
      return textBlock(richToPlainText(element.text, (element as { format?: unknown }).format), element.x, element.y, element.w, element.fontSize, element.color, {
        fontFamily: boardFontStack(element.fontFamily),
        bold: element.bold,
        align: element.align,
      });
    case 'shape': {
      const fill = element.fill === 'transparent' ? 'none' : element.fill;
      if (element.shape === 'rect') {
        return `<rect x="${num(element.x)}" y="${num(element.y)}" width="${num(element.w)}" height="${num(element.h)}" rx="6" fill="${fill}" stroke="${element.color}" stroke-width="${num(element.strokeWidth)}" />`;
      }
      if (element.shape === 'ellipse') {
        return `<ellipse cx="${num(element.x + element.w / 2)}" cy="${num(element.y + element.h / 2)}" rx="${num(element.w / 2)}" ry="${num(element.h / 2)}" fill="${fill}" stroke="${element.color}" stroke-width="${num(element.strokeWidth)}" />`;
      }
      const points = [
        `${num(element.x + element.w / 2)},${num(element.y)}`,
        `${num(element.x + element.w)},${num(element.y + element.h)}`,
        `${num(element.x)},${num(element.y + element.h)}`,
      ].join(' ');
      return `<polygon points="${points}" fill="${fill}" stroke="${element.color}" stroke-width="${num(element.strokeWidth)}" />`;
    }
    case 'line':
      return [
        `<line x1="${num(element.x1)}" y1="${num(element.y1)}" x2="${num(element.x2)}" y2="${num(element.y2)}" stroke="${element.color}" stroke-width="${num(element.strokeWidth)}" stroke-linecap="round" />`,
        element.arrow ? arrowHead(element.x1, element.y1, element.x2, element.y2, element.color, element.strokeWidth) : '',
      ].join('');
    case 'sticky':
      return [
        `<rect x="${num(element.x)}" y="${num(element.y)}" width="${num(element.w)}" height="${num(element.h)}" rx="8" fill="${element.color}" stroke="#d6c98a" stroke-width="1" />`,
        textBlock(richToPlainText(element.text, (element as { format?: unknown }).format), element.x + 14, element.y + 14, Math.max(20, element.w - 28), element.fontSize, element.textColor, { fontFamily: boardFontStack(element.fontFamily) }),
      ].join('');
    case 'tool':
      return card(element.x, element.y, element.w, element.h, '#ecfeff', '#0891b2', element.title, element.tool === 'atlas' ? 'أطلس' : 'مختبر العلوم');
    case 'interactive':
      return card(element.x, element.y, element.w, element.h, '#ecfdf5', '#059669', element.title, 'محاكاة تفاعلية');
    case 'image': {
      const href = safeImageHref(element.src);
      if (!href) {
        return `<rect x="${num(element.x)}" y="${num(element.y)}" width="${num(element.w)}" height="${num(element.h)}" fill="#f1f5f9" stroke="#94a3b8" stroke-dasharray="8 4" />`;
      }
      return `<image href="${esc(href)}" x="${num(element.x)}" y="${num(element.y)}" width="${num(element.w)}" height="${num(element.h)}" preserveAspectRatio="xMidYMid meet" />`;
    }
  }
}

function plainMarkdown(markdown: string): string {
  return markdown
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/[#>*_`~[\]()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 4000);
}

export function slideSvg(slide: BoardSlide, fallbackTitle = ''): string {
  const documentText = slide.document ? plainMarkdown(slide.document) : '';
  const body = [
    `<rect width="${BOARD_WIDTH}" height="${BOARD_HEIGHT}" fill="${slide.background}" />`,
    ...slide.elements.map(elementSvg),
    documentText
      ? textBlock(documentText, 80, 110, BOARD_WIDTH - 160, 22, '#0f172a')
      : '',
  ].join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${BOARD_WIDTH}" height="${BOARD_HEIGHT}" viewBox="0 0 ${BOARD_WIDTH} ${BOARD_HEIGHT}" role="img"><title>${esc(slide.title || fallbackTitle || 'سبورة')}</title>${body}</svg>`;
}

function download(url: string, filename: string) {
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
}

export function exportSvgSlides(doc: BoardDoc, options: { onProgress?: (done: number, total: number) => void } = {}): void {
  const slides = slidePages(doc);
  slides.forEach((slide, index) => {
    const svg = slideSvg(slide, doc.title);
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
    download(url, slideFileName(doc.title, index, 'svg'));
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    options.onProgress?.(index + 1, slides.length);
  });
}
