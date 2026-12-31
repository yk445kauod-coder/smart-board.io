import type { IconLang, IconMatch } from './iconIndex';

/**
 * Entry point for the icon library. The keyword index and its data load on first use only,
 * so the rest of the teacher bundle does not pay for them.
 */
export type { IconLang, IconMatch } from './iconIndex';

export async function findIcon(query: string, lang: IconLang = 'ar', limit = 5): Promise<IconMatch[]> {
  const mod = await import('./iconIndex');
  return mod.findIcon(query, lang, limit);
}
