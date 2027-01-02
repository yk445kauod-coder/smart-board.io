import type { SimModule } from '../../types';

type Loader = () => Promise<{ default: SimModule }>;

/** Lazy loaders for batch A sims. Keys must match the ids in metaA.ts. */
export const LOADERS_A: Record<string, Loader> = {
  netForce: () => import('./netForce'),
  surfaceFriction: () => import('./surfaceFriction'),
  atwood: () => import('./atwood'),
  newton2: () => import('./newton2'),
  circularMotion: () => import('./circularMotion'),
  torque: () => import('./torque'),
  momentInertia: () => import('./momentInertia'),
  skatePark: () => import('./skatePark'),
  shmPhase: () => import('./shmPhase'),
  dampedDriven: () => import('./dampedDriven'),
  coupledPendulums: () => import('./coupledPendulums'),
  collisions2D: () => import('./collisions2D'),
  projectileDrag: () => import('./projectileDrag'),
  riverCrossing: () => import('./riverCrossing'),
  kepler: () => import('./kepler'),
  springSeriesParallel: () => import('./springSeriesParallel'),
  buoyancy: () => import('./buoyancy'),
  pascal: () => import('./pascal'),
  bernoulli: () => import('./bernoulli'),
  calorimetry: () => import('./calorimetry'),
  thermalExpansion: () => import('./thermalExpansion'),
  kineticGas: () => import('./kineticGas'),
  brownian: () => import('./brownian'),
  carnotPV: () => import('./carnotPV'),
};
