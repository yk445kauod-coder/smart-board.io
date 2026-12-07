import Konva from 'konva';
import type { BoardDoc, BoardElement, BoardSlide } from '../../shared/board/model';

export type ExportFormat = 'png' | 'pdf';

export interface ExportOptions {
  onProgress?: (done: number, total: number) => void;
}

export function slidePages(doc: BoardDoc): BoardSlide[] {
  if (doc.slides.length > 0) return doc.slides;
  return [{
    id: 'slide-1',
    title: doc.title,
    background: doc.background,
    elements: doc.elements,
    document: doc.document,
    mode: doc.mode === 'infinite' ? 'infinite' : 'canvas',
  }];
}

export function slideFileName(title: string, index: number, extension: string): string {
  const safe = (title.trim() || 'board').replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, '-').slice(0, 60);
  return `${safe}-${String(index + 1).padStart(2, '0')}.${extension}`;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('image failed'));
    image.src = src;
  });
}

function card(layer: Konva.Layer, element: Extract<BoardElement, { kind: 'tool' | 'interactive' }>) {
  layer.add(new Konva.Rect({
    x: element.x, y: element.y, width: element.w, height: element.h,
    fill: element.kind === 'tool' ? '#ecfeff' : '#ecfdf5',
    stroke: element.kind === 'tool' ? '#0891b2' : '#059669',
    strokeWidth: 2, cornerRadius: 14,
  }));
  layer.add(new Konva.Text({
    x: element.x + 18, y: element.y + 18, width: element.w - 36, height: element.h - 36,
    text: `${element.title}\n\n${element.kind === 'tool' ? 'أداة تفاعلية' : 'محاكاة تفاعلية'}`,
    fontSize: 24, fontFamily: 'IBM Plex Sans Arabic, Cairo, sans-serif', fill: '#0f172a',
    align: 'right', direction: 'rtl', verticalAlign: 'middle', wrap: 'word',
  }));
}

async function drawElement(layer: Konva.Layer, element: BoardElement): Promise<void> {
  switch (element.kind) {
    case 'stroke':
      layer.add(new Konva.Line({
        points: element.points.flatMap((point) => [point.x, point.y]),
        stroke: element.color, strokeWidth: element.width, lineCap: 'round', lineJoin: 'round',
        tension: element.tool === 'highlighter' ? 0.2 : 0.4,
        opacity: element.tool === 'highlighter' ? 0.35 : 1,
      }));
      return;
    case 'text':
      layer.add(new Konva.Text({
        x: element.x, y: element.y, width: element.w, height: element.h,
        text: element.text, fontSize: element.fontSize, fontFamily: 'IBM Plex Sans Arabic, Cairo, sans-serif',
        fontStyle: element.bold ? 'bold' : 'normal', fill: element.color,
        align: element.align === 'middle' ? 'center' : element.align === 'end' ? 'right' : 'left',
        direction: /[\u0600-\u06ff]/.test(element.text) ? 'rtl' : 'ltr', wrap: 'word', lineHeight: 1.35,
      }));
      return;
    case 'shape':
      if (element.shape === 'rect') {
        layer.add(new Konva.Rect({ x: element.x, y: element.y, width: element.w, height: element.h, stroke: element.color, strokeWidth: element.strokeWidth, fill: element.fill, cornerRadius: 6 }));
      } else if (element.shape === 'ellipse') {
        layer.add(new Konva.Ellipse({ x: element.x + element.w / 2, y: element.y + element.h / 2, radiusX: element.w / 2, radiusY: element.h / 2, stroke: element.color, strokeWidth: element.strokeWidth, fill: element.fill }));
      } else {
        layer.add(new Konva.Line({ points: [element.x + element.w / 2, element.y, element.x + element.w, element.y + element.h, element.x, element.y + element.h], closed: true, stroke: element.color, strokeWidth: element.strokeWidth, fill: element.fill }));
      }
      return;
    case 'line': {
      const props = { points: [element.x1, element.y1, element.x2, element.y2], stroke: element.color, strokeWidth: element.strokeWidth, fill: element.color };
      layer.add(element.arrow ? new Konva.Arrow({ ...props, pointerLength: 14, pointerWidth: 12 }) : new Konva.Line(props));
      return;
    }
    case 'sticky':
      layer.add(new Konva.Rect({ x: element.x, y: element.y, width: element.w, height: element.h, fill: element.color, cornerRadius: 8, shadowColor: '#0f172a', shadowOpacity: 0.18, shadowBlur: 10, shadowOffsetY: 4 }));
      layer.add(new Konva.Text({ x: element.x + 14, y: element.y + 14, width: element.w - 28, height: element.h - 28, text: element.text, fontSize: element.fontSize, fontFamily: 'IBM Plex Sans Arabic, Cairo, sans-serif', fill: element.textColor, wrap: 'word', align: /[\u0600-\u06ff]/.test(element.text) ? 'right' : 'left', direction: /[\u0600-\u06ff]/.test(element.text) ? 'rtl' : 'ltr', verticalAlign: 'top' }));
      return;
    case 'image':
      try {
        const image = await loadImage(element.src);
        layer.add(new Konva.Image({ image, x: element.x, y: element.y, width: element.w, height: element.h }));
      } catch {
        layer.add(new Konva.Rect({ x: element.x, y: element.y, width: element.w, height: element.h, fill: '#f1f5f9', stroke: '#94a3b8', dash: [8, 4] }));
      }
      return;
    case 'tool':
    case 'interactive':
      card(layer, element);
      return;
  }
}

export async function renderSlide(slide: BoardSlide): Promise<string> {
  const container = document.createElement('div');
  container.style.position = 'fixed';
  container.style.left = '-20000px';
  container.style.top = '0';
  container.style.width = '1600px';
  container.style.height = '900px';
  document.body.appendChild(container);
  const stage = new Konva.Stage({ container, width: 1600, height: 900 });
  const layer = new Konva.Layer();
  stage.add(layer);
  layer.add(new Konva.Rect({ width: 1600, height: 900, fill: slide.background }));
  for (const element of slide.elements) await drawElement(layer, element);
  layer.draw();
  const url = stage.toDataURL({ pixelRatio: 1, mimeType: 'image/png' });
  stage.destroy();
  container.remove();
  return url;
}

function download(url: string, filename: string) {
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
}

export async function exportSlides(doc: BoardDoc, format: ExportFormat, options: ExportOptions = {}): Promise<void> {
  const slides = slidePages(doc);
  const images: string[] = [];
  for (let index = 0; index < slides.length; index += 1) {
    images.push(await renderSlide(slides[index]!));
    options.onProgress?.(index + 1, slides.length);
  }
  if (format === 'png') {
    images.forEach((image, index) => download(image, slideFileName(doc.title, index, 'png')));
    return;
  }
  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF({ orientation: 'landscape', unit: 'px', format: [1600, 900], compress: true });
  images.forEach((image, index) => {
    if (index > 0) pdf.addPage([1600, 900], 'landscape');
    pdf.addImage(image, 'PNG', 0, 0, 1600, 900);
  });
  pdf.save(`${(doc.title.trim() || 'board').replace(/[\\/:*?"<>|]+/g, '-')}.pdf`);
}
