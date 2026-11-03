/**
 * Validación de resultados. El servidor nunca confía en las métricas del
 * cliente: reproduce el registro y aplica estas reglas (docs/metrics.md).
 */
import { BACKSPACE, DELETE_WORD, type Keystroke } from '../engine/session.js';
import type { TestMetrics } from '../engine/metrics.js';
import { levelMultiplier } from '../games/scoring.js';

export type ResultStatus = 'valid' | 'flagged' | 'rejected';

export interface ValidationOutcome {
  status: ResultStatus;
  flags: string[];
}

export const LIMITS = {
  /** WPM neto por encima del cual se rechaza. */
  rejectWpm: 300,
  /** WPM neto por encima del cual se marca para revisión. */
  flagWpm: 220,
  /** Mediana mínima de intervalos entre pulsaciones (ms). */
  minMedianIntervalMs: 25,
  minIntervalsForMedian: 20,
  /** Desviación típica mínima de intervalos (ms) antes de sospechar de un bot. */
  minIntervalStdDevMs: 3,
  minIntervalsForStdDev: 30,
  /** Pulsaciones máximas por segundo de prueba (incluye ráfagas de autocorrección). */
  maxKeystrokesPerSecond: 25,
  maxLogLength: 20000,
  /** Tolerancia de reloj entre cliente y servidor (ms). */
  clockToleranceMs: 1000,
} as const;

/** Comprueba la forma del registro: eventos válidos y tiempos crecientes. */
export function checkLogShape(log: unknown): log is Keystroke[] {
  if (!Array.isArray(log) || log.length === 0 || log.length > LIMITS.maxLogLength) return false;
  let previous = 0;
  for (let i = 0; i < log.length; i++) {
    const event: unknown = log[i];
    if (!Array.isArray(event) || event.length !== 2) return false;
    const [t, k] = event as [unknown, unknown];
    if (typeof t !== 'number' || !Number.isFinite(t) || t < 0) return false;
    if (i === 0 && t !== 0) return false;
    if (t < previous) return false;
    if (typeof k !== 'string' || k.length === 0 || k.length > 2) return false;
    if (k !== BACKSPACE && k !== DELETE_WORD && /\p{Cc}/u.test(k)) return false;
    previous = t;
  }
  return true;
}

function intervals(log: readonly Keystroke[]): number[] {
  const result: number[] = [];
  for (let i = 1; i < log.length; i++) result.push((log[i]?.[0] ?? 0) - (log[i - 1]?.[0] ?? 0));
  return result;
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? (sorted[mid] ?? 0) : ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2;
}

function stdDev(values: number[]): number {
  if (values.length === 0) return 0;
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  return Math.sqrt(values.reduce((acc, v) => acc + (v - mean) ** 2, 0) / values.length);
}

export interface ValidationInput {
  metrics: TestMetrics;
  log: readonly Keystroke[];
  /** Tiempo real medido por el servidor entre la emisión de la prueba y el envío. */
  serverElapsedMs?: number;
}

export function validateResult({ metrics, log, serverElapsedMs }: ValidationInput): ValidationOutcome {
  const flags: string[] = [];
  let rejected = false;

  if (metrics.typedKeystrokes === 0 || metrics.elapsedMs <= 0) {
    return { status: 'rejected', flags: ['empty_result'] };
  }
  if (metrics.wpm > LIMITS.rejectWpm) {
    flags.push('impossible_speed');
    rejected = true;
  } else if (metrics.wpm > LIMITS.flagWpm) {
    flags.push('extreme_speed');
  }

  const gaps = intervals(log);
  if (gaps.length >= LIMITS.minIntervalsForMedian && median(gaps) < LIMITS.minMedianIntervalMs) {
    flags.push('inhuman_intervals');
    rejected = true;
  }
  if (gaps.length >= LIMITS.minIntervalsForStdDev && stdDev(gaps) < LIMITS.minIntervalStdDevMs) {
    flags.push('robotic_rhythm');
  }
  const seconds = Math.max(1, metrics.elapsedMs / 1000);
  if (log.length / seconds > LIMITS.maxKeystrokesPerSecond) {
    flags.push('keystroke_flood');
    rejected = true;
  }
  if (serverElapsedMs !== undefined && serverElapsedMs + LIMITS.clockToleranceMs < metrics.elapsedMs) {
    flags.push('time_mismatch');
    rejected = true;
  }

  if (rejected) return { status: 'rejected', flags };
  return { status: flags.length > 0 ? 'flagged' : 'valid', flags };
}

/** Límites de plausibilidad para resultados de videojuegos. */
export interface GameResultInput {
  score: number;
  durationMs: number;
  wordsTyped: number;
  charsTyped: number;
  wpm: number;
  accuracy: number;
  levelReached: number;
}

export const GAME_LIMITS = {
  maxWpm: 250,
  /** Puntos máximos por carácter a nivel 1 (se multiplica por el multiplicador de nivel). */
  maxPointsPerChar: 20,
  maxLevel: 100,
  maxDurationMs: 2 * 60 * 60 * 1000,
} as const;

export function validateGameResult(input: GameResultInput): ValidationOutcome {
  const flags: string[] = [];
  const values = [input.score, input.durationMs, input.wordsTyped, input.charsTyped, input.wpm, input.accuracy, input.levelReached];
  if (values.some((v) => !Number.isFinite(v) || v < 0)) return { status: 'rejected', flags: ['invalid_values'] };
  if (input.accuracy > 100) flags.push('invalid_accuracy');
  if (input.durationMs > GAME_LIMITS.maxDurationMs) flags.push('too_long');
  if (input.levelReached > GAME_LIMITS.maxLevel) flags.push('impossible_level');
  if (input.wpm > GAME_LIMITS.maxWpm) flags.push('impossible_speed');
  if (input.score > input.charsTyped * GAME_LIMITS.maxPointsPerChar * levelMultiplier(input.levelReached)) flags.push('impossible_score');
  const minutes = input.durationMs / 60000;
  if (minutes > 0 && input.charsTyped / 5 / minutes > GAME_LIMITS.maxWpm * 1.2) flags.push('impossible_volume');
  if (input.wordsTyped > input.charsTyped) flags.push('inconsistent_counts');
  return { status: flags.length > 0 ? 'rejected' : 'valid', flags };
}
