/**
 * Reglas verificables de progresión: XP, niveles, rangos de habilidad,
 * rachas, certificados y logros. Documentadas en docs/modules.md.
 */
import type { SkillTier } from '../types.js';

// ---------------------------------------------------------------- Niveles y XP

/** XP total necesaria para alcanzar el nivel L: 25 × (L − 1)². */
export function xpForLevel(level: number): number {
  return 25 * Math.max(0, level - 1) ** 2;
}

export function levelFromXp(xp: number): number {
  return Math.floor(Math.sqrt(Math.max(0, xp) / 25)) + 1;
}

export interface LevelProgress {
  level: number;
  xp: number;
  currentLevelXp: number;
  nextLevelXp: number;
  /** 0–1 dentro del nivel actual. */
  progress: number;
}

export function levelProgress(xp: number): LevelProgress {
  const level = levelFromXp(xp);
  const currentLevelXp = xpForLevel(level);
  const nextLevelXp = xpForLevel(level + 1);
  return { level, xp, currentLevelXp, nextLevelXp, progress: (xp - currentLevelXp) / (nextLevelXp - currentLevelXp) };
}

export const MAX_XP_PER_TEST = 300;

/** XP de una prueba: palabras correctas ponderadas por precisión (máx. 300). */
export function xpForTest(correctChars: number, accuracy: number): number {
  const xp = Math.round((correctChars / 5) * (accuracy / 100) ** 2);
  return Math.min(MAX_XP_PER_TEST, Math.max(0, xp));
}

/** XP de una lección: 10 por estrella + base de 5 si se aprueba. */
export function xpForLesson(stars: number, passed: boolean): number {
  return (passed ? 5 : 0) + 10 * Math.max(0, Math.min(3, stars));
}

/** XP de un juego: 1 por cada 50 puntos (máx. 100). */
export function xpForGame(score: number): number {
  return Math.min(100, Math.max(0, Math.floor(score / 50)));
}

// ---------------------------------------------------------------- Rangos de habilidad

export const TIER_MIN_WPM: Record<SkillTier, number> = {
  beginner: 0,
  basic: 20,
  intermediate: 35,
  advanced: 55,
  expert: 80,
};

export function tierForWpm(wpm: number): SkillTier {
  if (wpm >= TIER_MIN_WPM.expert) return 'expert';
  if (wpm >= TIER_MIN_WPM.advanced) return 'advanced';
  if (wpm >= TIER_MIN_WPM.intermediate) return 'intermediate';
  if (wpm >= TIER_MIN_WPM.basic) return 'basic';
  return 'beginner';
}

export function nextTier(tier: SkillTier): SkillTier | null {
  const order: SkillTier[] = ['beginner', 'basic', 'intermediate', 'advanced', 'expert'];
  return order[order.indexOf(tier) + 1] ?? null;
}

// ---------------------------------------------------------------- Rachas (días UTC)

export function utcDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function daysBetween(fromDay: string, toDay: string): number {
  return Math.round((Date.parse(`${toDay}T00:00:00Z`) - Date.parse(`${fromDay}T00:00:00Z`)) / 86400000);
}

export interface StreakState {
  current: number;
  longest: number;
  lastActivityDay: string | null;
}

/** Actualiza la racha al registrar actividad en `today` (YYYY-MM-DD, UTC). */
export function updateStreak(state: StreakState, today: string): StreakState {
  if (state.lastActivityDay === today) return state;
  const gap = state.lastActivityDay ? daysBetween(state.lastActivityDay, today) : Infinity;
  if (gap < 0) return state;
  const current = gap === 1 ? state.current + 1 : 1;
  return { current, longest: Math.max(state.longest, current), lastActivityDay: today };
}

/** Racha vigente: se pierde si el último día activo fue antes de ayer. */
export function activeStreak(state: StreakState, today: string): number {
  if (!state.lastActivityDay) return 0;
  return daysBetween(state.lastActivityDay, today) <= 1 ? state.current : 0;
}

// ---------------------------------------------------------------- Certificados

export type CertificateCategory = Exclude<SkillTier, 'beginner'>;

export const CERTIFICATE_RULES: readonly { category: CertificateCategory; minWpm: number; minAccuracy: number }[] = [
  { category: 'expert', minWpm: 80, minAccuracy: 95 },
  { category: 'advanced', minWpm: 55, minAccuracy: 94 },
  { category: 'intermediate', minWpm: 35, minAccuracy: 92 },
  { category: 'basic', minWpm: 20, minAccuracy: 90 },
];

/** Duraciones de prueba (segundos) aceptadas para emitir un certificado. */
export const CERTIFICATE_MIN_DURATION = 60;

export function certificateCategory(wpm: number, accuracy: number): CertificateCategory | null {
  return CERTIFICATE_RULES.find((rule) => wpm >= rule.minWpm && accuracy >= rule.minAccuracy)?.category ?? null;
}

// ---------------------------------------------------------------- Logros

export type AchievementRule =
  | { type: 'tests_completed'; value: number }
  | { type: 'wpm'; value: number }
  | { type: 'accuracy'; value: number }
  | { type: 'streak'; value: number }
  | { type: 'words_typed'; value: number }
  | { type: 'lessons_completed'; value: number }
  | { type: 'games_played'; value: number }
  | { type: 'game_score'; game: string; value: number }
  | { type: 'challenges_completed'; value: number }
  | { type: 'races_completed'; value: number }
  | { type: 'races_won'; value: number }
  | { type: 'level'; value: number }
  | { type: 'practice_minutes'; value: number };

/** Datos agregados del usuario (calculados a partir de registros reales). */
export interface ProgressSnapshot {
  testsCompleted: number;
  /** Mejor WPM neto en pruebas válidas de al menos 15 s. */
  bestWpm: number;
  /** Mejor precisión en pruebas válidas con al menos 100 pulsaciones. */
  bestAccuracy: number;
  longestStreak: number;
  wordsTyped: number;
  lessonsCompleted: number;
  gamesPlayed: number;
  gameBest: Record<string, number>;
  challengesCompleted: number;
  racesCompleted: number;
  racesWon: number;
  level: number;
  practiceSeconds: number;
}

export function ruleMet(rule: AchievementRule, s: ProgressSnapshot): boolean {
  switch (rule.type) {
    case 'tests_completed': return s.testsCompleted >= rule.value;
    case 'wpm': return s.bestWpm >= rule.value;
    case 'accuracy': return s.bestAccuracy >= rule.value;
    case 'streak': return s.longestStreak >= rule.value;
    case 'words_typed': return s.wordsTyped >= rule.value;
    case 'lessons_completed': return s.lessonsCompleted >= rule.value;
    case 'games_played': return s.gamesPlayed >= rule.value;
    case 'game_score': return (s.gameBest[rule.game] ?? 0) >= rule.value;
    case 'challenges_completed': return s.challengesCompleted >= rule.value;
    case 'races_completed': return s.racesCompleted >= rule.value;
    case 'races_won': return s.racesWon >= rule.value;
    case 'level': return s.level >= rule.value;
    case 'practice_minutes': return s.practiceSeconds >= rule.value * 60;
  }
}

/** Progreso hacia una regla (0–1), útil para mostrar barras de avance. */
export function ruleProgress(rule: AchievementRule, s: ProgressSnapshot): number {
  const current = ((): number => {
    switch (rule.type) {
      case 'tests_completed': return s.testsCompleted;
      case 'wpm': return s.bestWpm;
      case 'accuracy': return s.bestAccuracy;
      case 'streak': return s.longestStreak;
      case 'words_typed': return s.wordsTyped;
      case 'lessons_completed': return s.lessonsCompleted;
      case 'games_played': return s.gamesPlayed;
      case 'game_score': return s.gameBest[rule.game] ?? 0;
      case 'challenges_completed': return s.challengesCompleted;
      case 'races_completed': return s.racesCompleted;
      case 'races_won': return s.racesWon;
      case 'level': return s.level;
      case 'practice_minutes': return s.practiceSeconds / 60;
    }
  })();
  return rule.value > 0 ? Math.min(1, current / rule.value) : 1;
}

const RULE_TYPES = new Set<AchievementRule['type']>([
  'tests_completed', 'wpm', 'accuracy', 'streak', 'words_typed', 'lessons_completed', 'games_played',
  'game_score', 'challenges_completed', 'races_completed', 'races_won', 'level', 'practice_minutes',
]);

export function isAchievementRule(value: unknown): value is AchievementRule {
  if (typeof value !== 'object' || value === null) return false;
  const rule = value as Record<string, unknown>;
  if (!RULE_TYPES.has(rule.type as AchievementRule['type'])) return false;
  if (typeof rule.value !== 'number' || !Number.isFinite(rule.value) || rule.value < 0) return false;
  if (rule.type === 'game_score' && typeof rule.game !== 'string') return false;
  return true;
}

export function emptySnapshot(): ProgressSnapshot {
  return {
    testsCompleted: 0, bestWpm: 0, bestAccuracy: 0, longestStreak: 0, wordsTyped: 0, lessonsCompleted: 0,
    gamesPlayed: 0, gameBest: {}, challengesCompleted: 0, racesCompleted: 0, racesWon: 0, level: 1, practiceSeconds: 0,
  };
}
