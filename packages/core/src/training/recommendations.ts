/**
 * Sistema de entrenamiento inteligente (determinista y explicable).
 * Cada recomendación incluye los datos que la justifican.
 */
import type { SkillTier } from '../types.js';
import { nextTier, TIER_MIN_WPM, tierForWpm } from '../gamification/progression.js';

export interface ItemStat {
  item: string;
  attempts: number;
  errors: number;
  totalLatencyMs?: number;
}

export interface RecentResult {
  wpm: number;
  accuracy: number;
  /** ISO date. */
  createdAt: string;
}

export interface TrainingInput {
  keys: ItemStat[];
  bigrams: ItemStat[];
  words: ItemStat[];
  /** Resultados más recientes primero. */
  recent: RecentResult[];
}

export interface WeakItem {
  item: string;
  attempts: number;
  errors: number;
  errorRate: number;
  avgLatencyMs: number | null;
}

export type RecommendationAction =
  | { type: 'practice'; mode: 'weak'; keys: string[] }
  | { type: 'practice'; mode: 'combos' }
  | { type: 'practice'; mode: 'custom'; words: string[] }
  | { type: 'lesson'; tier: SkillTier }
  | { type: 'test'; duration: number };

export interface Recommendation {
  code:
    | 'more_data'
    | 'practice_weak_keys'
    | 'practice_slow_keys'
    | 'practice_bigrams'
    | 'practice_words'
    | 'focus_accuracy'
    | 'push_speed'
    | 'advance_level'
    | 'review_basics';
  priority: number;
  params: Record<string, string | number>;
  action?: RecommendationAction;
}

export interface TrainingReport {
  sampleSize: number;
  avgWpm: number;
  avgAccuracy: number;
  tier: SkillTier;
  trend: 'up' | 'down' | 'flat' | 'insufficient';
  /** Diferencia de WPM medio: últimas 5 pruebas vs. 5 anteriores. */
  trendDelta: number;
  overallErrorRate: number;
  weakKeys: WeakItem[];
  slowKeys: WeakItem[];
  weakBigrams: WeakItem[];
  problemWords: WeakItem[];
  goals: { wpm: number; accuracy: number };
  advance: { ready: boolean; next: SkillTier | null; requiredWpm: number | null };
  recommendations: Recommendation[];
}

export const MIN_KEY_ATTEMPTS = 15;
export const MIN_BIGRAM_ATTEMPTS = 8;
export const MIN_WORD_ATTEMPTS = 2;
export const MIN_RESULTS_FOR_TREND = 6;
/** Pruebas recientes necesarias y precisión mínima para recomendar subir de nivel. */
export const ADVANCE_WINDOW = 5;
export const ADVANCE_MIN_ACCURACY = 95;

const round1 = (v: number): number => Math.round(v * 10) / 10;
const mean = (values: number[]): number => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0);

function toWeak(stat: ItemStat): WeakItem {
  return {
    item: stat.item,
    attempts: stat.attempts,
    errors: stat.errors,
    errorRate: stat.attempts > 0 ? stat.errors / stat.attempts : 0,
    avgLatencyMs: stat.totalLatencyMs !== undefined && stat.attempts > 0 ? stat.totalLatencyMs / stat.attempts : null,
  };
}

/** Elementos cuya tasa de error supera 1,5× la media global (y al menos 5 %). */
function weakest(stats: ItemStat[], minAttempts: number, baseline: number, limit: number): WeakItem[] {
  const threshold = Math.max(0.05, baseline * 1.5);
  return stats
    .filter((s) => s.attempts >= minAttempts && s.item.trim() !== '')
    .map(toWeak)
    .filter((w) => w.errorRate >= threshold)
    .sort((a, b) => b.errorRate - a.errorRate || b.attempts - a.attempts)
    .slice(0, limit);
}

/** Teclas cuya latencia media supera en un 35 % la media de todas las teclas. */
function slowest(stats: ItemStat[], limit: number): WeakItem[] {
  const measured = stats.filter((s) => s.attempts >= MIN_KEY_ATTEMPTS && s.totalLatencyMs !== undefined && s.item !== ' ').map(toWeak);
  const avg = mean(measured.map((m) => m.avgLatencyMs ?? 0));
  if (avg <= 0) return [];
  return measured
    .filter((m) => (m.avgLatencyMs ?? 0) > avg * 1.35)
    .sort((a, b) => (b.avgLatencyMs ?? 0) - (a.avgLatencyMs ?? 0))
    .slice(0, limit);
}

/** Objetivo de velocidad: +10 % redondeado al múltiplo de 5 superior. */
export function speedGoal(avgWpm: number): number {
  return Math.max(15, Math.ceil((avgWpm * 1.1) / 5) * 5);
}

/** Objetivo de precisión escalonado: 92 → 95 → 97 → 98 → 99. */
export function accuracyGoal(avgAccuracy: number): number {
  for (const step of [92, 95, 97, 98, 99]) if (avgAccuracy < step) return step;
  return 99;
}

export function analyzeTraining(input: TrainingInput): TrainingReport {
  const recent = input.recent.slice(0, 20);
  const avgWpm = round1(mean(recent.map((r) => r.wpm)));
  const avgAccuracy = round1(mean(recent.map((r) => r.accuracy)));
  const tier = tierForWpm(avgWpm);

  let trend: TrainingReport['trend'] = 'insufficient';
  let trendDelta = 0;
  if (recent.length >= MIN_RESULTS_FOR_TREND) {
    const latest = mean(recent.slice(0, 5).map((r) => r.wpm));
    const previous = mean(recent.slice(5, 10).map((r) => r.wpm));
    trendDelta = round1(latest - previous);
    trend = Math.abs(trendDelta) < 1.5 ? 'flat' : trendDelta > 0 ? 'up' : 'down';
  }

  const totalAttempts = input.keys.reduce((acc, k) => acc + k.attempts, 0);
  const totalErrors = input.keys.reduce((acc, k) => acc + k.errors, 0);
  const overallErrorRate = totalAttempts > 0 ? totalErrors / totalAttempts : 0;

  const weakKeys = weakest(input.keys.filter((k) => k.item !== ' '), MIN_KEY_ATTEMPTS, overallErrorRate, 6);
  const slowKeys = slowest(input.keys, 5).filter((s) => !weakKeys.some((w) => w.item === s.item));
  const weakBigrams = weakest(input.bigrams, MIN_BIGRAM_ATTEMPTS, overallErrorRate, 6);
  const problemWords = input.words
    .filter((w) => w.attempts >= MIN_WORD_ATTEMPTS && w.errors > 0)
    .map(toWeak)
    .filter((w) => w.errorRate >= 0.34)
    .sort((a, b) => b.errorRate - a.errorRate || b.errors - a.errors)
    .slice(0, 10);

  const window = recent.slice(0, ADVANCE_WINDOW);
  const next = nextTier(tier);
  const requiredWpm = next ? TIER_MIN_WPM[next] : null;
  const windowAccuracy = mean(window.map((r) => r.accuracy));
  const windowWpm = mean(window.map((r) => r.wpm));
  const ready =
    next !== null && window.length >= ADVANCE_WINDOW && windowAccuracy >= ADVANCE_MIN_ACCURACY && requiredWpm !== null && windowWpm >= requiredWpm * 0.9;

  const recommendations: Recommendation[] = [];
  if (recent.length < 3) {
    recommendations.push({ code: 'more_data', priority: 100, params: { needed: 3 - recent.length }, action: { type: 'test', duration: 60 } });
  }
  if (weakKeys.length > 0) {
    recommendations.push({
      code: 'practice_weak_keys',
      priority: 90,
      params: {
        keys: weakKeys.map((w) => w.item).join(' '),
        worst: weakKeys[0]?.item ?? '',
        rate: round1((weakKeys[0]?.errorRate ?? 0) * 100),
        average: round1(overallErrorRate * 100),
      },
      action: { type: 'practice', mode: 'weak', keys: weakKeys.map((w) => w.item) },
    });
  }
  if (recent.length >= 3 && avgAccuracy < 92) {
    recommendations.push({ code: 'focus_accuracy', priority: 85, params: { accuracy: avgAccuracy, goal: accuracyGoal(avgAccuracy) } });
  }
  if (weakBigrams.length > 0) {
    recommendations.push({
      code: 'practice_bigrams',
      priority: 70,
      params: { bigrams: weakBigrams.map((b) => b.item).join(' '), rate: round1((weakBigrams[0]?.errorRate ?? 0) * 100) },
      action: { type: 'practice', mode: 'custom', words: weakBigrams.map((b) => b.item) },
    });
  }
  if (problemWords.length > 0) {
    recommendations.push({
      code: 'practice_words',
      priority: 60,
      params: { words: problemWords.slice(0, 5).map((w) => w.item).join(', '), count: problemWords.length },
      action: { type: 'practice', mode: 'custom', words: problemWords.map((w) => w.item) },
    });
  }
  if (slowKeys.length > 0) {
    recommendations.push({
      code: 'practice_slow_keys',
      priority: 50,
      params: { keys: slowKeys.map((s) => s.item).join(' '), latency: Math.round(slowKeys[0]?.avgLatencyMs ?? 0) },
      action: { type: 'practice', mode: 'weak', keys: slowKeys.map((s) => s.item) },
    });
  }
  if (recent.length >= 3 && avgAccuracy >= 97) {
    recommendations.push({ code: 'push_speed', priority: 55, params: { wpm: avgWpm, goal: speedGoal(avgWpm) }, action: { type: 'test', duration: 30 } });
  }
  if (ready && next) {
    recommendations.push({
      code: 'advance_level',
      priority: 95,
      params: { next, wpm: round1(windowWpm), accuracy: round1(windowAccuracy) },
      action: { type: 'lesson', tier: next },
    });
  }
  if (recent.length >= 3 && tier === 'beginner') {
    recommendations.push({ code: 'review_basics', priority: 40, params: { wpm: avgWpm }, action: { type: 'lesson', tier: 'beginner' } });
  }
  recommendations.sort((a, b) => b.priority - a.priority);

  return {
    sampleSize: recent.length,
    avgWpm,
    avgAccuracy,
    tier,
    trend,
    trendDelta,
    overallErrorRate: round1(overallErrorRate * 100) / 100,
    weakKeys,
    slowKeys,
    weakBigrams,
    problemWords,
    goals: { wpm: speedGoal(avgWpm), accuracy: accuracyGoal(avgAccuracy) },
    advance: { ready, next, requiredWpm },
    recommendations,
  };
}

// ---------------------------------------------------------------- Evaluación de lecciones

export interface LessonTargets {
  targetWpm: number;
  minAccuracy: number;
}

export interface LessonEvaluation {
  passed: boolean;
  stars: 0 | 1 | 2 | 3;
  recommendation: 'repeat_accuracy' | 'practice_speed' | 'continue' | 'excellent';
}

/**
 * 1 estrella: precisión ≥ mínima. 2: además WPM ≥ objetivo.
 * 3: además precisión ≥ mínima + 5 (máx. 99).
 */
export function evaluateLesson(wpm: number, accuracy: number, targets: LessonTargets): LessonEvaluation {
  const passed = accuracy >= targets.minAccuracy;
  if (!passed) return { passed, stars: 0, recommendation: 'repeat_accuracy' };
  const fast = wpm >= targets.targetWpm;
  const precise = accuracy >= Math.min(99, targets.minAccuracy + 5);
  const stars = (1 + (fast ? 1 : 0) + (fast && precise ? 1 : 0)) as 1 | 2 | 3;
  return { passed, stars, recommendation: stars === 3 ? 'excellent' : fast ? 'continue' : 'practice_speed' };
}

/** Agrega estadísticas por elemento (útil para invitados en el navegador). */
export function mergeItemStats(target: Map<string, ItemStat>, additions: Iterable<[string, { attempts: number; errors: number; totalLatencyMs?: number }]>): void {
  for (const [item, add] of additions) {
    const current = target.get(item) ?? { item, attempts: 0, errors: 0, totalLatencyMs: 0 };
    current.attempts += add.attempts;
    current.errors += add.errors;
    current.totalLatencyMs = (current.totalLatencyMs ?? 0) + (add.totalLatencyMs ?? 0);
    target.set(item, current);
  }
}
