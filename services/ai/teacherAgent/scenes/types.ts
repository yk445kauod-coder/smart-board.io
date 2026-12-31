import type { SceneCanvas } from './svgKit';

export type ParamSpec =
  | { kind: 'number'; min: number; max: number; default: number }
  | { kind: 'string'; max: number; default: string; values?: string[] }
  | { kind: 'boolean'; default: boolean };

export interface SceneSpec {
  id: string;
  /** Arabic and English display titles. */
  title: [string, string];
  /** Lowercase words that pick this scene from lesson text (Arabic and English). */
  keywords: string[];
  /** Visible wording for each label key the scene uses: [Arabic, English]. */
  labels: Record<string, [string, string]>;
  /** Scene-specific parameters, on top of the shared ones (lang, speed, highlight, labels). */
  params?: Record<string, ParamSpec>;
  build: (c: SceneCanvas) => void;
}
