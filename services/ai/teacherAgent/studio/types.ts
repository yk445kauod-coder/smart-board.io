import type { StudioData } from './schemas';

export type StudioSummaryShape = StudioData['summary'];
export type StudioCardShape = StudioData['cards']['cards'][number];
export type MindMapShape = StudioData['mindmap'];
