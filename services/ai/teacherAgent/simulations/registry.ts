import type { Params, SimMeta, SimModule } from './types';
import { SIM_META as BASE_META } from './sims/meta';
import { META_A } from './metaA';
import { LOADERS_A } from './sims/a/loaders';
import { META_B } from './metaB';
import { LOADERS_B } from './sims/b/loaders';
import { META_C } from './metaC';
import { LOADERS_C } from './sims/c/loaders';
import { META_D } from './metaD';
import { LOADERS_D } from './sims/d/loaders';
import { normalizeDigits, normalizeKey, sanitizeParams, type SanitizeReport } from './core/params';

/**
 * Registry of teacher simulations. Metadata is synchronous and small; the physics and drawing for
 * each simulation load through an explicit dynamic import, so every simulation is its own chunk.
 */

const SIM_META: SimMeta[] = [...BASE_META, ...META_A, ...META_B, ...META_C, ...META_D];

export const SIM_IDS: string[] = SIM_META.map((m) => m.id);

const LOADERS: Record<string, () => Promise<{ default: SimModule }>> = {
  ...LOADERS_A,
  projectile: () => import('./sims/projectile'),
  pendulum: () => import('./sims/pendulum'),
  spring: () => import('./sims/spring'),
  freefall: () => import('./sims/freefall'),
  incline: () => import('./sims/incline'),
  collisions: () => import('./sims/collisions'),
  orbits: () => import('./sims/orbits'),
  waves: () => import('./sims/waves'),
  circuit: () => import('./sims/circuit'),
  gasLaw: () => import('./sims/gasLaw'),
  grapher: () => import('./sims/grapher'),
  unitCircle: () => import('./sims/unitCircle'),
  optics: () => import('./sims/optics'),
  states: () => import('./sims/states'),
  ph: () => import('./sims/ph'),
  reactionRates: () => import('./sims/reactionRates'),
  ...LOADERS_B,
  ...LOADERS_C,
  ...LOADERS_D,
};

/** Names a model or a member might use instead of the exact id. Keys are normalised. */
const ALIASES: Record<string, string> = {
  pendulum: 'pendulum',
  gas: 'gasLaw',
  idealgas: 'gasLaw',
  projectilemotion: 'projectile',
  freefall: 'freefall',
  airdrag: 'freefall',
  fall: 'freefall',
  inclinedplane: 'incline',
  friction: 'incline',
  collision: 'collisions',
  momentum: 'collisions',
  orbit: 'orbits',
  gravity: 'orbits',
  wave: 'waves',
  interference: 'waves',
  ohm: 'circuit',
  ohmslaw: 'circuit',
  quadratic: 'grapher',
  parabola: 'grapher',
  function: 'grapher',
  graph: 'grapher',
  unitcircle: 'unitCircle',
  trigonometry: 'unitCircle',
  hooke: 'spring',
  lens: 'optics',
  refraction: 'optics',
  matter: 'states',
  statesofmatter: 'states',
  acid: 'ph',
  acidbase: 'ph',
  titration: 'ph',
  reaction: 'reactionRates',
  reactionrate: 'reactionRates',
  kinetics: 'reactionRates',
};

const BY_ID = new Map(SIM_META.map((m) => [m.id, m] as const));
const BY_NORM = new Map(SIM_META.map((m) => [normalizeKey(m.id), m.id] as const));

export function getMeta(id: string): SimMeta | undefined {
  return BY_ID.get(id);
}

/** Resolve an id, a near-spelling or an alias to a real simulation id. Returns undefined if none fits. */
export function resolveSimId(raw: string): string | undefined {
  const trimmed = raw.trim();
  if (BY_ID.has(trimmed)) return trimmed;
  const k = normalizeKey(normalizeDigits(trimmed));
  if (!k) return undefined;
  // Last resort: an Arabic or English keyword ("بندول", "دائرة كهربية") names the simulation.
  return BY_NORM.get(k) ?? ALIASES[k] ?? findSimByText(trimmed);
}

/**
 * Keyword fallback: find the simulation whose keywords appear most in a lesson text (Arabic or
 * English). Returns undefined when nothing matches, so the caller can leave the lesson as is.
 */
export function findSimByText(text: string): string | undefined {
  const haystack = normalizeDigits(text).toLowerCase();
  let best: { id: string; score: number } | undefined;
  for (const meta of SIM_META) {
    let score = 0;
    for (const kw of meta.keywords) {
      if (kw.length >= 2 && haystack.includes(kw.toLowerCase())) score += kw.length;
    }
    if (score > 0 && (!best || score > best.score)) best = { id: meta.id, score };
  }
  return best?.id;
}

/** Validate parameters for a simulation. Unknown ids return undefined. */
export function prepareSim(
  rawId: string,
  rawParams: unknown,
): { id: string; params: Params; report: SanitizeReport } | undefined {
  const id = resolveSimId(rawId);
  const meta = id ? BY_ID.get(id) : undefined;
  if (!id || !meta) return undefined;
  const report = sanitizeParams(meta, rawParams);
  return { id, params: report.params, report };
}

export async function loadSim(id: string): Promise<SimModule> {
  const loader = LOADERS[id];
  if (!loader) throw new Error(`unknown simulation: ${id}`);
  const mod = await loader();
  return mod.default;
}

/** The simulation lines for the assistant prompt: a short header, then the ids in lines of at most 480 characters. */
export function promptIdsLine(): string[] {
  return ['simulation {sim, params, autoplay}. sim is one of these ids:', ...simIdLines()];
}

export function listByText(query: string): SimMeta[] {
  const q = normalizeDigits(query).trim().toLowerCase();
  if (!q) return SIM_META;
  return SIM_META.filter((m) => {
    const hay = [m.id, m.title.en, m.title.ar, m.summary.en, m.summary.ar, m.subject, ...m.keywords]
      .join(' ')
      .toLowerCase();
    return hay.includes(q);
  });
}

export type { Params };

/** The simulation ids, wrapped into lines of at most 480 characters so each prompt line stays short. */
export function simIdLines(): string[] {
  const out: string[] = [];
  let cur = '';
  for (const id of SIM_IDS) {
    if (cur && `${cur}|${id}`.length > 480) { out.push(cur); cur = id; } else cur = cur ? `${cur}|${id}` : id;
  }
  if (cur) out.push(cur);
  return out;
}
