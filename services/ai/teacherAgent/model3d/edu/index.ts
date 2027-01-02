/**
 * The educational model kit: one registry, Arabic and English names, named
 * parts, and search keywords. Used by the teacher tools and by the build script.
 */
import { ELEMENTS, EduModel, atomModel } from './kit';
import { ANIMAL_CELL, DNA_MODEL, PLANT_CELL } from './life';
import { BASIC_SHAPES, SOLID_MODELS } from './geometry';
import { MOLECULE_MODELS } from './molecules';
import { SPACE_MODELS } from './space';
import { MORE_MODELS } from './more';
import { HEART_MODEL } from './heart';

export type { EduModel, EduGroup } from './kit';

export const ATOM_MODELS: EduModel[] = ELEMENTS.map(atomModel);

export const EDU_MODELS: EduModel[] = [
  ...ATOM_MODELS,
  ...MOLECULE_MODELS,
  DNA_MODEL,
  HEART_MODEL,
  ANIMAL_CELL,
  PLANT_CELL,
  ...SPACE_MODELS,
  ...SOLID_MODELS,
  ...BASIC_SHAPES,
  ...MORE_MODELS,
];

export function eduById(id: string): EduModel | undefined {
  return EDU_MODELS.find((m) => m.id === id);
}

/** File name used for the GLB and the library entry, e.g. atom.H -> atom-H. */
export function eduFileName(id: string): string {
  return id.replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '');
}
