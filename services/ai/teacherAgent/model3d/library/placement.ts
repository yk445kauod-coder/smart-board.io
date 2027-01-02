/**
 * Arguments for the agent action model.place_on_board when it places a library model
 * (the `library` field) instead of a designed model. Checked here, before anything is
 * staged on the board, so a bad id or a bad edit is refused with a plain message.
 */
import { LIBRARY, type LibraryModel } from './search';
import { normalizeEdits, type ModelEdits } from './edits';

export const PLACE_LIMITS = { min: 40, max: 1200, pos: 4000, titleMax: 80 } as const;

export interface LibraryPlacement {
  library: string;
  model: LibraryModel;
  x: number;
  y: number;
  w: number;
  h: number;
  title?: string;
  edits: ModelEdits;
}

export type PlacementResult = { ok: true; value: LibraryPlacement } | { ok: false; error: string };

function num(v: unknown, min: number, max: number): number | null {
  return typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : null;
}

/** Same input as the tool schema: library id, x, y, w, h, optional title and edits. */
export function parseLibraryPlacement(args: Record<string, unknown>): PlacementResult {
  const id = typeof args.library === 'string' ? args.library.trim() : '';
  if (!id) return { ok: false, error: 'library must be a model id from models.search' };
  const model = LIBRARY.find((m) => m.id === id);
  if (!model) return { ok: false, error: `no library model ${id.slice(0, 40)}, use models.search first` };
  const x = num(args.x, -PLACE_LIMITS.pos, PLACE_LIMITS.pos);
  const y = num(args.y, -PLACE_LIMITS.pos, PLACE_LIMITS.pos);
  const w = num(args.w, PLACE_LIMITS.min, PLACE_LIMITS.max);
  const h = num(args.h, PLACE_LIMITS.min, PLACE_LIMITS.max);
  if (x === null || y === null) return { ok: false, error: 'x and y must be numbers' };
  if (w === null || h === null) return { ok: false, error: `w and h must be between ${PLACE_LIMITS.min} and ${PLACE_LIMITS.max}` };
  let title: string | undefined;
  if (args.title !== undefined) {
    if (typeof args.title !== 'string' || args.title.length > PLACE_LIMITS.titleMax) {
      return { ok: false, error: `title must be text up to ${PLACE_LIMITS.titleMax} characters` };
    }
    title = args.title.trim() || undefined;
  }
  const edits = normalizeEdits(args.edits);
  if (edits.ok === false) return { ok: false, error: edits.error };
  return { ok: true, value: { library: model.id, model, x, y, w, h, ...(title ? { title } : {}), edits: edits.value } };
}

/** JSON schema fragment added to model.place_on_board for the library form. */
export const LIBRARY_PLACE_PROPERTIES = {
  library: { type: 'string', maxLength: 60, description: 'Library model id from models.search, e.g. "molecule.water".' },
  edits: {
    type: 'object',
    description: 'Optional changes to the library model: rotateSpeed (0.2 to 3) and parts keyed by part name ("*" for all), each with color, metalness, roughness, emissive, emissiveIntensity, opacity, visible, position, rotation, scale.',
  },
} as const;
