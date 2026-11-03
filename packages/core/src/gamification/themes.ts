/**
 * Temas visuales. Algunos se desbloquean como recompensa virtual por nivel
 * o por logro; el servidor valida el desbloqueo al guardar ajustes.
 */
export type ThemeUnlock = { type: 'default' } | { type: 'level'; value: number } | { type: 'achievement'; code: string };

export interface ThemeDef {
  id: string;
  scheme: 'dark' | 'light';
  unlock: ThemeUnlock;
}

export const THEMES: readonly ThemeDef[] = [
  { id: 'midnight', scheme: 'dark', unlock: { type: 'default' } },
  { id: 'paper', scheme: 'light', unlock: { type: 'default' } },
  { id: 'ocean', scheme: 'dark', unlock: { type: 'level', value: 3 } },
  { id: 'forest', scheme: 'dark', unlock: { type: 'level', value: 5 } },
  { id: 'sand', scheme: 'light', unlock: { type: 'level', value: 8 } },
  { id: 'mono', scheme: 'dark', unlock: { type: 'level', value: 12 } },
  { id: 'sunset', scheme: 'dark', unlock: { type: 'achievement', code: 'wpm_50' } },
  { id: 'neon', scheme: 'dark', unlock: { type: 'achievement', code: 'streak_7' } },
  { id: 'sakura', scheme: 'light', unlock: { type: 'achievement', code: 'accuracy_99' } },
];

export function findTheme(id: string): ThemeDef | undefined {
  return THEMES.find((theme) => theme.id === id);
}

export function isThemeUnlocked(theme: ThemeDef, level: number, achievementCodes: ReadonlySet<string>): boolean {
  switch (theme.unlock.type) {
    case 'default':
      return true;
    case 'level':
      return level >= theme.unlock.value;
    case 'achievement':
      return achievementCodes.has(theme.unlock.code);
  }
}
