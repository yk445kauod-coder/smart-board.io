import type { AiTask } from './router';

/** Platform-level overrides. Secrets never live here: only model, base URL,
 * priority, and the on/off switch are mutable from /admin. */
export interface ProviderOverride {
  enabled?: boolean;
  model?: string | null;
  baseUrl?: string | null;
  priority?: number | null;
}

export type ProviderOverrides = Record<string, ProviderOverride>;

export interface ProviderCatalogEntry {
  id: string;
  label: string;
  tasks: AiTask[];
  enabled: boolean;
  active: boolean;
  configurable: boolean;
  requiresKey: boolean;
  keyPresent: boolean;
  productionApproved: boolean;
  model: string;
  baseUrl: string;
  priority: number;
  reason: string | null;
  overridden: boolean;
}

export interface ProviderPatch {
  enabled?: boolean;
  model?: string | null;
  baseUrl?: string | null;
  priority?: number;
}
