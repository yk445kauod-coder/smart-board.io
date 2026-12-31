import { describe, expect, it } from 'vitest';
import { AgentAction } from '../../services/ai/teacherAgent/schema';
import { normalizeAction } from '../../services/ai/teacherAgent/normalize';
import { parseFunction, plotPolylines, clipSegment, niceStep, ticksBetween } from '../../services/ai/teacherAgent/visuals/plotMath';
import { changedFlags, fitTex, texBox, splitTokens } from '../../services/ai/teacherAgent/visuals/mathLayout';
import { triangleGeometry } from '../../services/ai/teacherAgent/visuals/geometry';
import { pickEmblem, frameGeometry, heroFallback } from '../../services/ai/teacherAgent/visuals/hero';
import { quizAnswerIndex, renderHeroParts, renderVisual, preferredSize } from '../../services/ai/teacherAgent/visuals/index';
import { esc, svgDataUrl, wrapText } from '../../services/ai/teacherAgent/visuals/svgKit';

const decode = (url: string): string => decodeURIComponent(url.slice(url.indexOf(',') + 1));

describe('visual actions: validation and normalisation', () => {
  it('accepts a formula, a solve, a plot and a quiz after normalisation', () => {
    const cases: unknown[] = [
      { type: 'formula', tex: '\\frac{a}{b} = c', caption: 'قانون' },
      { type: 'solve', title: 'حل المعادلة', steps: ['2x + 3 = 7', '2x = 4', 'x = 2'], notes: ['اطرح 3', 'اقسم على 2'] },
      { type: 'plot', fns: ['x^2 - 2'], xRange: [-3, 3], yRange: [-2, 8], points: [{ x: 0, y: -2, label: 'تقاطع' }] },
      { type: 'quiz', question: 'ما عاصمة مصر؟', choices: ['القاهرة', 'الإسكندرية'], answer: 1 },
    ];
    for (const raw of cases) {
      const parsed = AgentAction.safeParse(normalizeAction(raw));
      expect(parsed.success, JSON.stringify(raw)).toBe(true);
    }
  });

  it('rejects a solve with a single step and a quiz with one choice', () => {
    expect(AgentAction.safeParse({ type: 'solve', steps: ['x = 1'] }).success).toBe(false);
    expect(AgentAction.safeParse({ type: 'quiz', question: 'سؤال؟', choices: ['واحد'] }).success).toBe(false);
  });

  it('maps near-miss names to the visual families and keeps the old graph action', () => {
    expect(normalizeAction({ type: 'equation', tex: 'x=1' })).toMatchObject({ type: 'formula' });
    expect(normalizeAction({ type: 'mcq', question: 'سؤال؟', choices: ['أ', 'ب'] })).toMatchObject({ type: 'quiz' });
    expect(normalizeAction({ type: 'graph', fns: ['x'] })).toMatchObject({ type: 'graph' });
  });

  it('gives a quiz answer from a number, a letter, Arabic letter or the choice text', () => {
    const ch = ['Rome', 'Paris', 'Cairo'];
    expect(quizAnswerIndex(2, ch)).toBe(1);
    expect(quizAnswerIndex('C', ch)).toBe(2);
    expect(quizAnswerIndex('ب', ['أ', 'ب'])).toBe(1);
    expect(quizAnswerIndex('Paris', ch)).toBe(1);
    expect(quizAnswerIndex(9, ch)).toBeUndefined();
    expect(quizAnswerIndex('Berlin', ch)).toBeUndefined();
  });
});

describe('plot maths', () => {
  it('reads polynomial, trig and implicit-multiplication forms', () => {
    expect(parseFunction('2x^2 - 3')?.(2)).toBeCloseTo(5);
    expect(parseFunction('y = 3x + 1')?.(2)).toBeCloseTo(7);
    expect(parseFunction('2x')?.(4)).toBeCloseTo(8);
    expect(parseFunction('sin(x)')?.(Math.PI / 2)).toBeCloseTo(1);
    expect(parseFunction('sqrt(x)')?.(-1)).toBeNaN();
  });

  it('refuses anything that is not a plain expression', () => {
    expect(parseFunction('alert(1)')).toBeNull();
    expect(parseFunction('x; y')).toBeNull();
    expect(parseFunction('constructor')).toBeNull();
    expect(parseFunction('')).toBeNull();
  });

  it('clips a segment to the window', () => {
    const w = { x0: 0, x1: 10, y0: 0, y1: 10 };
    expect(clipSegment({ x: -5, y: 5 }, { x: 15, y: 5 }, w)).toEqual([{ x: 0, y: 5 }, { x: 10, y: 5 }]);
    expect(clipSegment({ x: -5, y: -5 }, { x: -1, y: -1 }, w)).toBeNull();
  });

  it('splits a curve at a discontinuity so no false line crosses the gap', () => {
    const lines = plotPolylines((x) => 1 / x, { x0: -2, x1: 2, y0: -5, y1: 5 });
    expect(lines.length).toBeGreaterThanOrEqual(2);
    for (const line of lines) {
      for (const p of line) {
        expect(p.y).toBeLessThanOrEqual(5 + 1e-9);
        expect(p.y).toBeGreaterThanOrEqual(-5 - 1e-9);
      }
    }
  });

  it('keeps every visible point inside the plot window', () => {
    const lines = plotPolylines((x) => x * x - 2, { x0: -3, x1: 3, y0: -2, y1: 8 });
    expect(lines.length).toBe(1);
    for (const p of lines[0]) {
      expect(p.x).toBeGreaterThanOrEqual(-3 - 1e-9);
      expect(p.x).toBeLessThanOrEqual(3 + 1e-9);
      expect(p.y).toBeGreaterThanOrEqual(-2 - 1e-9);
      expect(p.y).toBeLessThanOrEqual(8 + 1e-9);
    }
  });

  it('picks round tick steps and ticks inside the range', () => {
    expect(niceStep(10, 5)).toBe(2);
    expect(ticksBetween(-3, 3, 1)).toEqual([-3, -2, -1, 0, 1, 2, 3]);
  });
});

describe('maths layout and geometry', () => {
  it('fits a formula inside the width and height it is given', () => {
    const { box } = fitTex('\\frac{\\sqrt{b^2-4ac}}{2a} = x_{1}', 400, 160);
    expect(box.w).toBeLessThanOrEqual(400);
    expect(box.a + box.d).toBeLessThanOrEqual(160);
    expect(texBox('x^2', 40).w).toBeGreaterThan(0);
  });

  it('splits steps into tokens and marks only the changed terms', () => {
    expect(splitTokens('2x + 3 = 7')).toEqual(['2x', '+', '3', '=', '7']);
    expect(splitTokens('\\frac{1}{2} \\times x')).toEqual(['\\frac{1}{2}', '\\times', 'x']);
    const flags = changedFlags(['x', '+', '3', '=', '7'], ['x', '=', '7', '-', '3']);
    expect(flags).toEqual([false, false, false, true, true]);
    expect(changedFlags(null, ['x'])).toEqual([false]);
  });

  it('builds a triangle from three angles with the law of sines', () => {
    const t = triangleGeometry([30, 60, 90]);
    expect(t.ok).toBe(true);
    const ac = Math.hypot(t.C.x - t.A.x, t.C.y - t.A.y);
    expect(ac).toBeCloseTo(300 * Math.sin((60 * Math.PI) / 180), 3);
    expect(triangleGeometry([50, 50, 50]).ok).toBe(false);
  });
});

describe('layout sizes and text', () => {
  it('keeps every family inside the slide at a usable size', () => {
    const actions = [
      { type: 'formula', tex: 'a=b' },
      { type: 'quiz', question: 'سؤال قصير؟', choices: ['أ', 'ب'], answer: 1 },
      { type: 'infographic', kind: 'steps', items: ['أول', 'ثاني'], headers: [], rows: [] },
    ] as const;
    for (const a of actions) {
      const size = preferredSize(a as never);
      expect(size.w).toBeLessThanOrEqual(1520);
      expect(size.h).toBeLessThanOrEqual(900);
    }
  });

  it('wraps long Arabic text to the given width', () => {
    const lines = wrapText('هذا نص عربي طويل جدا يجب أن يلتف على عدة أسطر داخل الصندوق', 200, 24);
    expect(lines.length).toBeGreaterThan(1);
    for (const l of lines) expect(l.length * 24 * 0.56).toBeLessThanOrEqual(200 + 24 * 0.6);
  });
});

describe('escaping and rendering', () => {
  it('escapes markup in model text so it cannot inject elements', () => {
    expect(esc('<script>"x"&\'y\'</script>')).toBe('&lt;script&gt;&quot;x&quot;&amp;&#39;y&#39;&lt;/script&gt;');
    const url = renderVisual({ type: 'quiz', question: '<img src=x onerror=alert(1)> ما هو؟', choices: ['<b>أ</b>', 'ب'], answer: 1 }, { w: 800, h: 560 });
    const svg = decode(url);
    expect(svg).not.toContain('<img');
    expect(svg).not.toContain('<b>');
    expect(svg).toContain('&lt;img');
    expect(url.startsWith('data:image/svg+xml;charset=utf-8,')).toBe(true);
  });

  it('renders every family as an SVG picture with fade-in animation', () => {
    const samples = [
      { type: 'formula', tex: '\\frac{1}{2} + x^2' },
      { type: 'solve', steps: ['2x + 3 = 7', '2x = 4', 'x = 2'], notes: [] },
      { type: 'plot', fns: ['sin(x)'], xRange: [-6, 6], yRange: [-2, 2], points: [{ x: 0, y: 0, label: 'O' }] },
      { type: 'chart', kind: 'bar', labels: ['أ', 'ب'], values: [3, 5] },
      { type: 'chart', kind: 'pie', labels: ['أ', 'ب'], values: [1, 3] },
      { type: 'chart', kind: 'line', labels: ['أ', 'ب', 'ج'], values: [1, 4, 2] },
      { type: 'fraction', num: 3, den: 4, style: 'bar' },
      { type: 'fraction', num: 1, den: 3, style: 'circle' },
      { type: 'geometry', kind: 'triangle', labels: ['a', 'b', 'c'], angles: [30, 60, 90], right: true },
      { type: 'geometry', kind: 'cube', labels: ['a'], angles: [] },
      { type: 'geometry', kind: 'cylinder', labels: ['r', 'h'], angles: [] },
      { type: 'infographic', kind: 'cycle', items: ['أ', 'ب', 'ج'], headers: [], rows: [] },
      { type: 'infographic', kind: 'vs', items: [], headers: ['قبل', 'بعد'], rows: [['x', 'y']] },
      { type: 'infographic', kind: 'stat', items: ['70%', 'من الطلاب'], headers: [], rows: [] },
    ] as const;
    for (const s of samples) {
      const url = renderVisual(s as never, { w: 900, h: 600 });
      const svg = decode(url);
      expect(svg.startsWith('<svg')).toBe(true);
      expect(svg).toContain('viewBox="0 0 900 600"');
      expect(svg).toContain('<animate');
    }
  });

  it('frames a hero picture and falls back to a vector emblem by keyword', () => {
    expect(pickEmblem('خلية نبات وورقة')).toBe('plant');
    expect(pickEmblem('atom model')).toBe('atom');
    const parts = renderHeroParts('صورة لكتاب', 'درس القراءة', { w: 640, h: 420 });
    expect(parts.pictureRect.w).toBeLessThan(640);
    expect(parts.pictureRect.h).toBeGreaterThan(0);
    const g = frameGeometry(640, 420, true);
    expect(decode(parts.overlay)).toContain('fill-rule="evenodd"');
    expect(heroFallback(g, 'كتاب', 'عنوان')).toContain('fill="url(#hg)"');
  });

  it('builds data URLs that round-trip through encoding', () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg"><text>مرحبا &amp; ‘أهلا’</text></svg>';
    expect(decode(svgDataUrl(svg))).toBe(svg);
  });
});
