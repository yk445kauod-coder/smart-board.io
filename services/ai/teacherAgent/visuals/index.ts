import { renderFormula, renderSolve } from './mathLayout';
import { renderChart, renderFraction, renderNumberLine, renderPlot } from './charts';
import { renderGeometry } from './geometry';
import { renderInfographic, renderQuiz } from './infographic';
import { frameBackdrop, frameGeometry, frameOverlay, heroFallback } from './hero';
import { svgDataUrl } from './svgKit';
import type { VisualAction } from './types';

export type { VisualAction } from './types';
export { VISUAL_TYPES } from './types';
export { parseFunction, plotPolylines, clipSegment, niceStep, ticksBetween } from './plotMath';
export { texBox, fitTex, splitTokens, changedFlags } from './mathLayout';
export { triangleGeometry } from './geometry';
export { pickEmblem, frameGeometry, frameBackdrop, frameOverlay, heroFallback } from './hero';
export { esc, svgDataUrl, svgDoc } from './svgKit';

/** Default box size for each visual family, in board units. Scales are tried in order when it does not fit. */
export function preferredSize(a: VisualAction): { w: number; h: number } {
  switch (a.type) {
    case 'formula': return { w: 820, h: 340 };
    case 'solve': return { w: 960, h: Math.min(900, 200 + a.steps.length * 130) };
    case 'plot': return { w: 900, h: 620 };
    case 'chart': return { w: 820, h: 540 };
    case 'fraction': return { w: 640, h: 440 };
    case 'geometry': return { w: 720, h: 540 };
    case 'quiz': return { w: 820, h: 580 };
    case 'infographic':
      if (a.kind === 'steps' || a.kind === 'timeline') return { w: 1100, h: 480 };
      if (a.kind === 'vs') return { w: 1000, h: 580 };
      if (a.kind === 'stat') return { w: 520, h: 420 };
      if (a.kind === 'cycle') return { w: 760, h: 620 };
      if (a.kind === 'annotated') return { w: 1100, h: 620 };
      if (a.kind === 'compare') return { w: 1000, h: 600 };
      if (a.kind === 'flashcards') return { w: 1100, h: 620 };
      if (a.kind === 'hero') return { w: 720, h: 620 };
      if (a.kind === 'stats') return { w: 1000, h: 480 };
      return { w: 800, h: 560 };
    default: return { w: 720, h: 480 };
  }
}

/** Render one visual to a standalone SVG document. Returns the data URL the board shows as a picture. */
export function renderVisual(a: VisualAction, box: { w: number; h: number }): string {
  const w = Math.max(200, Math.round(box.w));
  const h = Math.max(200, Math.round(box.h));
  let svg: string;
  switch (a.type) {
    case 'formula': svg = renderFormula(a, { w, h }); break;
    case 'solve': svg = renderSolve(a, { w, h }); break;
    case 'plot': svg = renderPlot(a, { w, h }); break;
    case 'chart': svg = renderChart(a, { w, h }); break;
    case 'fraction': svg = renderFraction(a, { w, h }); break;
    case 'geometry': svg = renderGeometry(a, { w, h }); break;
    case 'infographic': svg = renderInfographic(a, { w, h }); break;
    case 'quiz': svg = renderQuiz({ question: a.question, choices: a.choices, answer: typeof a.answer === 'number' ? a.answer : undefined }, { w, h }); break;
    default: svg = renderFormula({ tex: '' }, { w, h });
  }
  return svgDataUrl(svg);
}

/** Backdrop, overlay and fallback picture for a framed hero image. */
export function renderHeroParts(description: string, caption: string | undefined, box: { w: number; h: number }): { backdrop: string; overlay: string; fallback: string; pictureRect: { x: number; y: number; w: number; h: number } } {
  const g = frameGeometry(box.w, box.h, !!caption);
  return {
    backdrop: svgDataUrl(frameBackdrop(g, caption)),
    overlay: svgDataUrl(frameOverlay(g)),
    fallback: svgDataUrl(heroFallback(g, description, caption)),
    pictureRect: g.pictureRect,
  };
}

const LETTERS = ['a', 'b', 'c', 'd'];
const ARABIC_LETTERS = ['أ', 'ب', 'ج', 'د'];

/**
 * The index (0-based) of the right choice. Accepts a number (1-based, so 1 is the first choice),
 * a letter (A-D or أ ب ج د), or the text of the choice. Returns undefined when it cannot be matched.
 */
export function quizAnswerIndex(answer: number | string | undefined, choices: string[]): number | undefined {
  if (answer === undefined || choices.length === 0) return undefined;
  if (typeof answer === 'number') {
    const i = Math.round(answer) - 1;
    return i >= 0 && i < choices.length ? i : undefined;
  }
  const s = String(answer).trim();
  const lower = s.toLowerCase();
  const li = LETTERS.indexOf(lower);
  if (li >= 0 && li < choices.length) return li;
  const ai = ARABIC_LETTERS.indexOf(s);
  if (ai >= 0 && ai < choices.length) return ai;
  const ti = choices.findIndex((c) => c.trim() === s);
  if (ti >= 0) return ti;
  const n = Number(s);
  if (Number.isInteger(n)) return quizAnswerIndex(n, choices);
  return undefined;
}
