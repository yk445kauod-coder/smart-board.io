/** Content of the visual actions. Shapes match the schema, so the executor passes them straight through. */

export type GeometryKind = 'triangle' | 'rectangle' | 'circle' | 'angle' | 'cube' | 'prism' | 'cylinder';
export type InfoKind = 'steps' | 'cycle' | 'vs' | 'timeline' | 'facts' | 'stat' | 'didYouKnow'
  | 'annotated' | 'compare' | 'flashcards' | 'hero' | 'stats';

export interface PlotPoint {
  x: number;
  y: number;
  label?: string;
}

export type VisualAction =
  | { type: 'formula'; tex: string; caption?: string }
  | { type: 'solve'; title?: string; steps: string[]; notes: string[] }
  | { type: 'plot'; title?: string; fns: string[]; xRange: [number, number]; yRange: [number, number]; points: PlotPoint[]; xLabel?: string; yLabel?: string }
  | { type: 'chart'; kind: 'bar' | 'pie' | 'line'; title?: string; labels: string[]; values: number[] }
  | { type: 'fraction'; num: number; den: number; style: 'bar' | 'circle'; title?: string }
  | { type: 'geometry'; kind: GeometryKind; title?: string; labels: string[]; angles: number[]; right?: boolean }
  | { type: 'infographic'; kind: InfoKind; title?: string; items: string[]; headers: string[]; rows: string[][] }
  | { type: 'quiz'; question: string; choices: string[]; answer?: number | string };

export type VisualType = VisualAction['type'];
export const VISUAL_TYPES: readonly VisualType[] = ['formula', 'solve', 'plot', 'chart', 'fraction', 'geometry', 'infographic', 'quiz'];
