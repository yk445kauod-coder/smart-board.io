/**
 * Shared types for the AI Teacher simulations.
 *
 * A simulation has two halves:
 *  - meta.ts: small, synchronous metadata (labels, parameter ranges, keywords). The schema,
 *    executor and prompt use this half, so it must stay tiny.
 *  - sims/<id>.ts: the model and the canvas drawing. These load lazily, one chunk per simulation,
 *    the first time a member opens one.
 */

export type SubjectId = 'physics' | 'chemistry' | 'math' | 'biology' | 'earth';

export interface Bilingual {
  ar: string;
  en: string;
}

export interface NumberParam {
  kind: 'number';
  key: string;
  label: Bilingual;
  min: number;
  max: number;
  step: number;
  default: number;
  unit?: string;
}

export interface BoolParam {
  kind: 'bool';
  key: string;
  label: Bilingual;
  default: boolean;
}

export type ParamDef = NumberParam | BoolParam;
export type ParamValue = number | boolean;
export type Params = Record<string, ParamValue>;

export interface Readout {
  key: string;
  label: Bilingual;
  value: number;
  unit?: string;
  digits?: number;
}

export interface Bar {
  key: string;
  label: Bilingual;
  value: number;
  max: number;
  color: string;
}

/** The mutable part of a simulation. Built by `create`, advanced by `step` with a fixed time step. */
export interface SimModel {
  step(dt: number): void;
  readouts(): Readout[];
  bars?(): Bar[];
}

export interface DrawCtx {
  ctx: CanvasRenderingContext2D;
  w: number;
  h: number;
  isAr: boolean;
}

export interface SimModule {
  create(params: Params): SimModel;
  draw(d: DrawCtx, model: SimModel, params: Params, time: number): void;
  /** False for static pictures (for example a graph): they still draw, but nothing moves. */
  animated: boolean;
}

export interface SimMeta {
  id: string;
  subject: SubjectId;
  title: Bilingual;
  summary: Bilingual;
  /** Lower-case words (Arabic and English) that point a lesson text at this simulation. */
  keywords: string[];
  params: ParamDef[];
}

export interface SimSnapshot {
  id: string;
  params: Params;
  time: number;
  playing: boolean;
}
