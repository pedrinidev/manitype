import { TypingSession, type Keystroke, type SessionOptions } from './session.js';

/** Unidad estándar: 5 caracteres = 1 palabra. */
export const CHARS_PER_WORD = 5;

export interface TestMetrics {
  /** WPM neto: caracteres correctos del texto final / 5 / minutos. */
  wpm: number;
  /** WPM bruto: todas las pulsaciones de carácter / 5 / minutos. */
  rawWpm: number;
  cpm: number;
  rawCpm: number;
  /** Porcentaje de pulsaciones correctas. */
  accuracy: number;
  /** Estabilidad del WPM bruto por segundo (0–100) o null si hay < 2 s completos. */
  consistency: number | null;
  correctChars: number;
  uncorrectedErrors: number;
  typedKeystrokes: number;
  correctKeystrokes: number;
  errors: number;
  backspaces: number;
  corrections: number;
  elapsedMs: number;
  /** round(WPM × (precisión/100)²). */
  score: number;
}

export interface TimelinePoint {
  second: number;
  /** WPM neto acumulado hasta ese segundo. */
  wpm: number;
  /** WPM bruto de ese segundo. */
  raw: number;
  errors: number;
}

export interface KeyStat {
  attempts: number;
  errors: number;
  totalLatencyMs: number;
}

export interface WordStat {
  attempts: number;
  errors: number;
}

export interface ReplayStats {
  keys: Map<string, KeyStat>;
  bigrams: Map<string, KeyStat>;
  words: Map<string, WordStat>;
}

export interface ReplayOptions extends SessionOptions {
  /** Límite del modo tiempo. Las pulsaciones con t ≥ límite se descartan. */
  timeLimitMs?: number;
  collectStats?: boolean;
}

export interface ReplayResult {
  session: TypingSession;
  metrics: TestMetrics;
  timeline: TimelinePoint[];
  stats: ReplayStats | null;
}

export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function wordsPerMinute(chars: number, elapsedMs: number): number {
  if (elapsedMs <= 0) return 0;
  return chars / CHARS_PER_WORD / (elapsedMs / 60000);
}

export function charsPerMinute(chars: number, elapsedMs: number): number {
  if (elapsedMs <= 0) return 0;
  return chars / (elapsedMs / 60000);
}

export function accuracyOf(correctKeystrokes: number, typedKeystrokes: number): number {
  return typedKeystrokes > 0 ? (correctKeystrokes / typedKeystrokes) * 100 : 0;
}

export function testScore(wpm: number, accuracy: number): number {
  return Math.round(wpm * (accuracy / 100) ** 2);
}

/** 100 × (1 − CV), acotado a [0, 100]. Null con menos de 2 muestras. */
export function consistencyOf(samples: readonly number[]): number | null {
  if (samples.length < 2) return null;
  const mean = samples.reduce((a, b) => a + b, 0) / samples.length;
  if (mean <= 0) return 0;
  const variance = samples.reduce((acc, s) => acc + (s - mean) ** 2, 0) / samples.length;
  const cv = Math.sqrt(variance) / mean;
  return Math.min(100, Math.max(0, 100 * (1 - cv)));
}

/** Duración oficial de una sesión ya reproducida. */
export function elapsedFor(session: TypingSession, timeLimitMs?: number): number {
  if (timeLimitMs !== undefined && !session.finished) return timeLimitMs;
  return session.lastTime;
}

export function metricsFromSession(session: TypingSession, elapsedMs: number, perSecondRaw: readonly number[]): TestMetrics {
  const accuracy = accuracyOf(session.correctKeystrokes, session.typedKeystrokes);
  const wpm = wordsPerMinute(session.correctChars, elapsedMs);
  const consistency = consistencyOf(perSecondRaw);
  return {
    wpm: round2(wpm),
    rawWpm: round2(wordsPerMinute(session.typedKeystrokes, elapsedMs)),
    cpm: round2(charsPerMinute(session.correctChars, elapsedMs)),
    rawCpm: round2(charsPerMinute(session.typedKeystrokes, elapsedMs)),
    accuracy: round2(accuracy),
    consistency: consistency === null ? null : round2(consistency),
    correctChars: session.correctChars,
    uncorrectedErrors: session.uncorrectedErrors,
    typedKeystrokes: session.typedKeystrokes,
    correctKeystrokes: session.correctKeystrokes,
    errors: session.errors,
    backspaces: session.backspaces,
    corrections: session.corrections,
    elapsedMs: Math.round(elapsedMs),
    score: testScore(wpm, accuracy),
  };
}

/** Normaliza una palabra para estadísticas: minúsculas, sin signos en los extremos. */
export function normalizeWord(word: string): string {
  return word.toLowerCase().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
}

function wordIndexMap(target: string): { index: Int32Array; words: string[] } {
  const index = new Int32Array(target.length).fill(-1);
  const words: string[] = [];
  const re = /\S+/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(target)) !== null) {
    const id = words.length;
    words.push(normalizeWord(match[0]));
    for (let i = match.index; i < match.index + match[0].length; i++) index[i] = id;
  }
  return { index, words };
}

function bump(map: Map<string, KeyStat>, item: string, error: boolean, latency: number): void {
  const stat = map.get(item) ?? { attempts: 0, errors: 0, totalLatencyMs: 0 };
  stat.attempts++;
  if (error) stat.errors++;
  stat.totalLatencyMs += latency;
  map.set(item, stat);
}

/**
 * Reproduce un registro de pulsaciones sobre el texto objetivo y calcula
 * el resultado oficial. Es la única fuente de verdad de las métricas.
 */
export function replay(target: string, log: readonly Keystroke[], options: ReplayOptions = {}): ReplayResult {
  const session = new TypingSession(target, options);
  const limit = options.timeLimitMs;

  // Primera pasada: aplicar eventos válidos para conocer la duración oficial.
  const applied: Keystroke[] = [];
  for (const event of log) {
    if (limit !== undefined && event[0] >= limit) break;
    applied.push(event);
    session.apply(event[1], event[0]);
    if (session.finished) break;
  }
  const elapsedMs = elapsedFor(session, limit);

  // Segunda pasada: línea temporal por segundo y estadísticas por tecla.
  const buckets = Math.max(1, Math.ceil(elapsedMs / 1000));
  const rawCounts = new Array<number>(buckets).fill(0);
  const errorCounts = new Array<number>(buckets).fill(0);
  const correctAt = new Array<number>(buckets).fill(0);
  const stats: ReplayStats | null = options.collectStats ? { keys: new Map(), bigrams: new Map(), words: new Map() } : null;
  const wordMap = stats ? wordIndexMap(target) : null;
  const wordErrors = new Set<number>();
  const wordsSeen = new Set<number>();

  const second = new TypingSession(target, options);
  let sec = 0;
  let prevT = 0;
  for (const [t, k] of applied) {
    while (sec < buckets - 1 && t >= (sec + 1) * 1000) correctAt[sec++] = second.correctChars;
    const typedBefore = second.typedKeystrokes;
    const errorsBefore = second.errors;
    const effect = second.apply(k, t);
    const bucket = Math.min(buckets - 1, Math.floor(t / 1000));
    rawCounts[bucket] = (rawCounts[bucket] ?? 0) + (second.typedKeystrokes - typedBefore);
    errorCounts[bucket] = (errorCounts[bucket] ?? 0) + (second.errors - errorsBefore);

    if (stats && wordMap && effect.type === 'type') {
      const expected = target[effect.pos] ?? '';
      const latency = second.log.length > 1 ? t - prevT : 0;
      bump(stats.keys, expected, !effect.correct, latency);
      const previous = effect.pos > 0 ? target[effect.pos - 1] : undefined;
      if (previous !== undefined && previous !== ' ' && expected !== ' ') {
        bump(stats.bigrams, previous + expected, !effect.correct, latency);
      }
      const wordId = wordMap.index[effect.pos] ?? -1;
      if (wordId >= 0) {
        wordsSeen.add(wordId);
        if (!effect.correct) wordErrors.add(wordId);
      }
    }
    prevT = t;
  }
  while (sec < buckets) correctAt[sec++] = second.correctChars;

  if (stats && wordMap) {
    for (const id of wordsSeen) {
      const word = wordMap.words[id] ?? '';
      if (word.length < 2 || word.length > 32) continue;
      const stat = stats.words.get(word) ?? { attempts: 0, errors: 0 };
      stat.attempts++;
      if (wordErrors.has(id)) stat.errors++;
      stats.words.set(word, stat);
    }
  }

  const timeline: TimelinePoint[] = [];
  for (let s = 0; s < buckets && elapsedMs > 0; s++) {
    const boundary = Math.min((s + 1) * 1000, elapsedMs);
    const length = boundary - s * 1000;
    timeline.push({
      second: s + 1,
      wpm: round2(wordsPerMinute(correctAt[s] ?? 0, boundary)),
      raw: round2(length > 0 ? wordsPerMinute(rawCounts[s] ?? 0, length) : 0),
      errors: errorCounts[s] ?? 0,
    });
  }

  const fullSeconds = Math.floor(elapsedMs / 1000);
  const perSecondRaw = rawCounts.slice(0, fullSeconds).map((count) => wordsPerMinute(count, 1000));
  return { session, metrics: metricsFromSession(session, elapsedMs, perSecondRaw), timeline, stats };
}
