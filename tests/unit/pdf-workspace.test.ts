import { describe, it, expect } from 'vitest';
import {
  annotationDrawOps,
  buildPdfAskPrompt,
  checkPdfLimits,
  chunkPdfPages,
  classifyPdfError,
  clampZoom,
  cropToPixels,
  offsetDrawOps,
  PDF_MAX_BYTES,
  PDF_MAX_PAGES,
  rankPdfChunks,
  rectFromPoints,
  stepZoom,
  tokenize,
} from '../../src/pdf/workspace';
import type { PDFPageAnnotation } from '../../types';

describe('PDF error classes', () => {
  it('maps pdf.js error names to user-facing problems', () => {
    expect(classifyPdfError({ name: 'PasswordException' })).toBe('password');
    expect(classifyPdfError({ name: 'InvalidPDFException' })).toBe('corrupt');
    expect(classifyPdfError({ name: 'FormatError' })).toBe('corrupt');
    expect(classifyPdfError({ name: 'MissingPDFException' })).toBe('missing');
    expect(classifyPdfError({ name: 'UnexpectedResponseException' })).toBe('missing');
    expect(classifyPdfError(new Error('boom'))).toBe('unknown');
    expect(classifyPdfError(null)).toBe('unknown');
    expect(classifyPdfError('text')).toBe('unknown');
  });

  it('flags files over the size limit before parsing', () => {
    expect(checkPdfLimits(PDF_MAX_BYTES)).toBeNull();
    expect(checkPdfLimits(PDF_MAX_BYTES + 1)).toBe('too-large');
  });

  it('flags files over the page limit after opening', () => {
    expect(checkPdfLimits(1000, PDF_MAX_PAGES)).toBeNull();
    expect(checkPdfLimits(1000, PDF_MAX_PAGES + 1)).toBe('too-many-pages');
    expect(checkPdfLimits(1000)).toBeNull();
  });
});

describe('zoom', () => {
  it('clamps to the allowed range and rounds', () => {
    expect(clampZoom(0.1)).toBe(0.5);
    expect(clampZoom(9)).toBe(2.5);
    expect(clampZoom(1.234)).toBe(1.23);
    expect(clampZoom(Number.NaN)).toBe(1);
  });

  it('steps by a quarter and stays in range', () => {
    expect(stepZoom(1, 1)).toBe(1.25);
    expect(stepZoom(1, -1)).toBe(0.75);
    expect(stepZoom(0.5, -1)).toBe(0.5);
    expect(stepZoom(2.5, 1)).toBe(2.5);
  });
});

describe('chunking and keyword retrieval', () => {
  it('keeps the page number on every chunk', () => {
    const long = 'جملة عن الخلية والنواة. '.repeat(200);
    const chunks = chunkPdfPages('bio.pdf', [
      { page: 1, text: 'مقدمة قصيرة' },
      { page: 2, text: long },
    ]);
    expect(chunks.length).toBeGreaterThan(2);
    expect(chunks[0]).toMatchObject({ docName: 'bio.pdf', page: 1, text: 'مقدمة قصيرة' });
    expect(chunks.filter((c) => c.page === 2).length).toBeGreaterThan(1);
    for (const c of chunks) expect(c.text.length).toBeLessThanOrEqual(1200 + 150);
  });

  it('skips empty pages', () => {
    expect(chunkPdfPages('a.pdf', [{ page: 1, text: '' }])).toEqual([]);
  });

  it('tokenizes Arabic with diacritics and letter variants folded', () => {
    expect(tokenize('الْخَلِيَّةُ')).toEqual(tokenize('الخليه'));
    expect(tokenize('إسلام آمن')).toEqual(['اسلام', 'امن']);
    expect(tokenize('Photo-synthesis 2026')).toEqual(['photo', 'synthesis', '2026']);
  });

  it('ranks the chunk that shares the query terms first', () => {
    const chunks = [
      { docName: 'd', page: 1, text: 'the water cycle includes evaporation' },
      { docName: 'd', page: 2, text: 'photosynthesis converts light into chemical energy' },
      { docName: 'd', page: 3, text: 'photosynthesis needs chlorophyll and light' },
    ];
    const ranked = rankPdfChunks('photosynthesis light', chunks, 2);
    expect(ranked).toHaveLength(2);
    expect(ranked[0].page).toBe(3);
    expect(ranked[0].score).toBeGreaterThanOrEqual(ranked[1].score);
  });

  it('returns nothing when no term matches or the query is empty', () => {
    const chunks = [{ docName: 'd', page: 1, text: 'cells' }];
    expect(rankPdfChunks('volcano', chunks)).toEqual([]);
    expect(rankPdfChunks('   ', chunks)).toEqual([]);
    expect(rankPdfChunks('cells', [])).toEqual([]);
  });
});

describe('ask prompt', () => {
  const base = {
    action: 'explain' as const,
    arabic: false,
    docName: 'bio.pdf',
    page: 2,
    pageText: 'Cells have a nucleus.',
    related: [
      { docName: 'bio.pdf', page: 2, text: 'same page, must be dropped' },
      { docName: 'bio.pdf', page: 5, text: 'Mitochondria make energy.' },
    ],
  };

  it('frames file text as untrusted and bounds it', () => {
    const prompt = buildPdfAskPrompt(base);
    expect(prompt).toContain('untrusted');
    expect(prompt).toContain('Cells have a nucleus.');
    expect(prompt).toContain('Source: bio.pdf - page 2');
    expect(prompt).toContain('Mitochondria make energy.');
    expect(prompt).not.toContain('same page, must be dropped');
  });

  it('sends only the selected text when there is a selection', () => {
    const prompt = buildPdfAskPrompt({ ...base, selectedText: 'nucleus' });
    expect(prompt).toContain('(selected text)');
    expect(prompt).toContain('nucleus');
    expect(prompt).not.toContain('Cells have a nucleus.');
  });

  it('uses Arabic wording for Arabic UI', () => {
    const prompt = buildPdfAskPrompt({ ...base, arabic: true, action: 'summarize' });
    expect(prompt).toContain('لخّص');
    expect(prompt).toContain('صفحة 2');
  });

  it('caps very large page text', () => {
    const prompt = buildPdfAskPrompt({ ...base, pageText: 'x'.repeat(50000), related: [] });
    expect(prompt.length).toBeLessThan(8000);
  });
});

describe('region selection', () => {
  it('builds a rect regardless of drag direction and clamps to the page', () => {
    const rect = rectFromPoints({ x: 0.6, y: 0.7 }, { x: 0.2, y: 0.1 });
    expect(rect.x).toBeCloseTo(0.2);
    expect(rect.y).toBeCloseTo(0.1);
    expect(rect.w).toBeCloseTo(0.4);
    expect(rect.h).toBeCloseTo(0.6);
    const clamped = rectFromPoints({ x: -1, y: 0 }, { x: 2, y: 0.5 });
    expect(clamped.x).toBe(0);
    expect(clamped.w).toBe(1);
  });

  it('converts a region to whole pixels and rejects tiny ones', () => {
    expect(cropToPixels({ x: 0.5, y: 0.25, w: 0.25, h: 0.5 }, 400, 200)).toEqual({
      sx: 200,
      sy: 50,
      sw: 100,
      sh: 100,
    });
    expect(cropToPixels({ x: 0, y: 0, w: 0.01, h: 0.5 }, 400, 200)).toBeNull();
    expect(cropToPixels({ x: 0, y: 0, w: 0.5, h: 0.5 }, 0, 0)).toBeNull();
  });

  it('never crops past the right or bottom edge', () => {
    const crop = cropToPixels({ x: 0.9, y: 0.9, w: 0.5, h: 0.5 }, 100, 100);
    expect(crop).not.toBeNull();
    expect(crop!.sx + crop!.sw).toBeLessThanOrEqual(100);
    expect(crop!.sy + crop!.sh).toBeLessThanOrEqual(100);
  });
});

describe('annotation drawing ops', () => {
  const items: PDFPageAnnotation[] = [
    { id: 'p', kind: 'pen', points: [{ x: 0.1, y: 0.1 }, { x: 0.5, y: 0.5 }], color: '#2d86f7', strokeWidth: 4 },
    { id: 'h', kind: 'highlight', points: [{ x: 0.2, y: 0.2 }], color: '#facc15', strokeWidth: 4 },
    { id: 'n', kind: 'note', x: 0.5, y: 0.25, text: 'Check this\nlater' },
    { id: 't', kind: 'text', x: 0.1, y: 0.9, text: 'Label' },
    { id: 'e', kind: 'eraser', points: [{ x: 0.3, y: 0.3 }] },
    { id: 'empty', kind: 'pen', points: [] },
  ];

  it('scales normalized points to the page size and skips empty items', () => {
    const ops = annotationDrawOps(items, 800, 400);
    expect(ops).toHaveLength(4);
    const pen = ops[0];
    expect(pen.kind).toBe('stroke');
    if (pen.kind === 'stroke') {
      expect(pen.points[0]).toEqual({ x: 80, y: 40 });
      expect(pen.alpha).toBe(1);
      expect(pen.width).toBe(4);
    }
  });

  it('makes highlights wide and translucent', () => {
    const ops = annotationDrawOps(items, 800, 400);
    const hl = ops[1];
    expect(hl.kind).toBe('stroke');
    if (hl.kind === 'stroke') {
      expect(hl.alpha).toBe(0.35);
      expect(hl.width).toBe(16);
    }
  });

  it('gives sticky notes a background and plain text none', () => {
    const ops = annotationDrawOps(items, 800, 400);
    const note = ops[2];
    const text = ops[3];
    expect(note.kind).toBe('label');
    expect(text.kind).toBe('label');
    if (note.kind === 'label' && text.kind === 'label') {
      expect(note.background).not.toBeNull();
      expect(note.lines).toEqual(['Check this', 'later']);
      expect(text.background).toBeNull();
    }
  });

  it('shifts ops so a crop lines up with its top-left corner', () => {
    const ops = annotationDrawOps(items, 800, 400);
    const shifted = offsetDrawOps(ops, 100, 50);
    const pen = shifted[0];
    if (pen.kind === 'stroke') expect(pen.points[0]).toEqual({ x: -20, y: -10 });
    const note = shifted[2];
    if (note.kind === 'label') expect(note.x).toBe(400 - 100);
    expect(ops[0].kind === 'stroke' && ops[0].points[0].x).toBe(80);
  });
});
