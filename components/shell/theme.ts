/** Theme choice for the shell. The choice is stored; "system" follows the device setting. */
export type ThemeChoice = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'sb-theme';

export function readThemeChoice(raw: string | null | undefined): ThemeChoice {
  return raw === 'light' || raw === 'dark' || raw === 'system' ? raw : 'system';
}

export function resolveTheme(choice: ThemeChoice, systemPrefersDark: boolean): ResolvedTheme {
  if (choice === 'system') return systemPrefersDark ? 'dark' : 'light';
  return choice;
}

/** The explicit choice that flips what is shown now. */
export function toggledChoice(current: ResolvedTheme): ThemeChoice {
  return current === 'dark' ? 'light' : 'dark';
}
