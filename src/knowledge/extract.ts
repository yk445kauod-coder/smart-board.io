import { joinTextItems, type PdfTextItem } from '../pdf/text';
import type { KnowledgeKind } from '../../shared/knowledge/model';

export interface ExtractedKnowledge {
  text: string;
  pages: number | null;
  kind: KnowledgeKind;
}

const PDF_WORKER_SRC = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString();

async function extractPdf(file: File): Promise<ExtractedKnowledge> {
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = PDF_WORKER_SRC;
  const data = await file.arrayBuffer();
  const document = await pdfjs.getDocument({ data }).promise;
  const parts: string[] = [];
  for (let page = 1; page <= document.numPages; page += 1) {
    const pageObject = await document.getPage(page);
    const content = await pageObject.getTextContent();
    parts.push(`[صفحة ${page}]\n${joinTextItems(content.items as PdfTextItem[])}`);
  }
  await document.destroy();
  return { text: parts.join('\n\n'), pages: document.numPages, kind: 'pdf' };
}

async function extractDocx(file: File): Promise<ExtractedKnowledge> {
  const module = await import('mammoth/mammoth.browser');
  const extract = module.default?.extractRawText ?? module.extractRawText;
  if (!extract) throw new Error('docx_parser_unavailable');
  const result = await extract({ arrayBuffer: await file.arrayBuffer() });
  return { text: result.value, pages: null, kind: 'docx' };
}

export async function extractKnowledgeFile(file: File): Promise<ExtractedKnowledge> {
  const name = file.name.toLowerCase();
  if (name.endsWith('.pdf') || file.type === 'application/pdf') return extractPdf(file);
  if (name.endsWith('.docx') || file.type.includes('wordprocessingml')) return extractDocx(file);
  if (name.endsWith('.txt') || name.endsWith('.md') || file.type.startsWith('text/')) {
    return { text: await file.text(), pages: null, kind: 'txt' };
  }
  throw new Error('unsupported_file_type');
}
