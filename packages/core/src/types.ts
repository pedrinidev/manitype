/** Tipos y constantes de dominio compartidos por web y API. */

export const LANGUAGES = ['es', 'en'] as const;
export type LanguageCode = (typeof LANGUAGES)[number];

export const LAYOUT_IDS = ['es-qwerty', 'en-qwerty'] as const;
export type LayoutId = (typeof LAYOUT_IDS)[number];

export const DEFAULT_LAYOUT: Record<LanguageCode, LayoutId> = {
  es: 'es-qwerty',
  en: 'en-qwerty',
};

/** Fuente del texto de una prueba. */
export const TEST_MODES = [
  'words',
  'phrases',
  'texts',
  'numbers',
  'punctuation',
  'symbols',
  'custom',
  'letters',
  'combos',
  'weak',
] as const;
export type TestMode = (typeof TEST_MODES)[number];

/** Contexto en el que se realiza una prueba. */
export const TEST_KINDS = ['test', 'practice', 'lesson', 'challenge', 'race'] as const;
export type TestKind = (typeof TEST_KINDS)[number];

/** Duraciones estándar (segundos) que participan en rankings. */
export const RANKED_DURATIONS = [15, 30, 60, 120] as const;
export type RankedDuration = (typeof RANKED_DURATIONS)[number];

export const MIN_CUSTOM_DURATION = 5;
export const MAX_CUSTOM_DURATION = 600;
export const WORD_COUNT_OPTIONS = [10, 25, 50, 100] as const;
export const MAX_WORD_COUNT = 500;

export const SKILL_TIERS = ['beginner', 'basic', 'intermediate', 'advanced', 'expert'] as const;
export type SkillTier = (typeof SKILL_TIERS)[number];

export const ROLES = ['user', 'editor', 'admin', 'superadmin'] as const;
export type Role = (typeof ROLES)[number];

export function isLanguage(value: unknown): value is LanguageCode {
  return typeof value === 'string' && (LANGUAGES as readonly string[]).includes(value);
}

export function isRankedDuration(value: unknown): value is RankedDuration {
  return typeof value === 'number' && (RANKED_DURATIONS as readonly number[]).includes(value);
}
