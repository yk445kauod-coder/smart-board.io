/** Plain types shared by the canvas layer. No runtime code here. */
import type { Rect } from '../layout';

export interface CanvasSource {
  /** Document name, as the user knows it. */
  doc?: string;
  /** 1-based page in the PDF. */
  page?: number;
  /** Chapter or section heading. */
  section?: string;
}

export type CanvasObjectKind = 'frame' | 'sticky' | 'pill' | 'heading' | 'divider' | 'tag' | 'sticker' | 'image';

export type Side = 'top' | 'right' | 'bottom' | 'left';

export interface BuildStep {
  id: string;
  kind: 'frame' | 'sticky' | 'pill' | 'heading' | 'divider' | 'tag' | 'connector';
  rect: Rect;
  color: string;
  durationMs: number;
  order: number;
}
