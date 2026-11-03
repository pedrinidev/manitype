/**
 * Datos de invitados guardados temporalmente en el navegador
 * (writing-block.md §4). Mismo formato de métricas que la API.
 */
import { mergeItemStats, normalizeGuestName, type ItemStat, type LanguageCode, type ReplayStats, type TestKind, type TestMetrics, type TestMode } from '@manitype/core';
import { readJson, removeKey, writeJson } from '../lib/storage';

const KEY = 'mt.guest.v1';
const MAX_RESULTS = 300;

export interface GuestResult {
  id: string;
  createdAt: string;
  kind: TestKind;
  mode: TestMode;
  language: LanguageCode;
  durationSeconds: number | null;
  metrics: TestMetrics;
}

interface StatTriple {
  keys: Record<string, ItemStat>;
  bigrams: Record<string, ItemStat>;
  words: Record<string, ItemStat>;
}

export interface GuestLessonProgress {
  stars: number;
  bestWpm: number;
  bestAccuracy: number;
  exerciseStars: Record<string, number>;
  completed: boolean;
}

interface GuestData {
  results: GuestResult[];
  stats: Partial<Record<LanguageCode, StatTriple>>;
  lessons: Record<string, GuestLessonProgress>;
  games: Record<string, { best: number; plays: number }>;
  challenges: Record<string, GuestChallengeRecord>;
}

export interface GuestChallengeRecord {
  bestScore: number;
  bestWpm: number;
  attempts: number;
  completed: boolean;
}

const empty = (): GuestData => ({ results: [], stats: {}, lessons: {}, games: {}, challenges: {} });

/** Juegos renombrados conservando su historial (migración 006 en el servidor). */
const RENAMED_GAMES: Record<string, string> = { 'word-balloons': 'word-kites' };

function load(): GuestData {
  const data = { ...empty(), ...readJson<Partial<GuestData>>(KEY, {}) };
  for (const [from, to] of Object.entries(RENAMED_GAMES)) {
    const old = data.games[from];
    if (!old) continue;
    const current = data.games[to] ?? { best: 0, plays: 0 };
    data.games[to] = { best: Math.max(current.best, old.best), plays: current.plays + old.plays };
    delete data.games[from];
  }
  return data;
}

function save(data: GuestData): void {
  writeJson(KEY, data);
}

export function guestResults(): GuestResult[] {
  return load().results;
}

export function addGuestResult(result: Omit<GuestResult, 'id' | 'createdAt'>, stats: ReplayStats | null): GuestResult {
  const data = load();
  const entry: GuestResult = { ...result, id: crypto.randomUUID(), createdAt: new Date().toISOString() };
  data.results = [entry, ...data.results].slice(0, MAX_RESULTS);
  if (stats) {
    const triple = data.stats[result.language] ?? { keys: {}, bigrams: {}, words: {} };
    for (const [name, source] of [['keys', stats.keys], ['bigrams', stats.bigrams], ['words', stats.words]] as const) {
      const map = new Map(Object.entries(triple[name]));
      mergeItemStats(map, source);
      triple[name] = Object.fromEntries(map);
    }
    data.stats[result.language] = triple;
  }
  save(data);
  return entry;
}

export function guestItemStats(language: LanguageCode): { keys: ItemStat[]; bigrams: ItemStat[]; words: ItemStat[] } {
  const triple = load().stats[language];
  return {
    keys: Object.values(triple?.keys ?? {}),
    bigrams: Object.values(triple?.bigrams ?? {}),
    words: Object.values(triple?.words ?? {}),
  };
}

/** Mejor WPM anterior del invitado para la misma categoría de prueba. */
export function guestPersonalBest(language: LanguageCode, mode: TestMode, durationSeconds: number | null, excludeId?: string): number | null {
  const best = load()
    .results.filter((r) => r.id !== excludeId && r.kind === 'test' && r.language === language && r.mode === mode && r.durationSeconds === durationSeconds)
    .reduce((max, r) => Math.max(max, r.metrics.wpm), -1);
  return best >= 0 ? best : null;
}

export function guestLessons(): Record<string, GuestLessonProgress> {
  return load().lessons;
}

export function saveGuestLesson(lessonId: number, exerciseId: number, stars: number, wpm: number, accuracy: number, exerciseIds: number[]): GuestLessonProgress {
  const data = load();
  const current = data.lessons[lessonId] ?? { stars: 0, bestWpm: 0, bestAccuracy: 0, exerciseStars: {}, completed: false };
  current.exerciseStars[exerciseId] = Math.max(current.exerciseStars[exerciseId] ?? 0, stars);
  const values = exerciseIds.map((id) => current.exerciseStars[id] ?? 0);
  const completed = values.length > 0 && values.every((v) => v >= 1);
  current.completed = current.completed || completed;
  current.stars = Math.max(current.stars, completed ? Math.min(...values) : 0);
  current.bestWpm = Math.max(current.bestWpm, wpm);
  current.bestAccuracy = Math.max(current.bestAccuracy, accuracy);
  data.lessons[lessonId] = current;
  save(data);
  return current;
}

export function guestGameRecord(slug: string): { best: number; plays: number } {
  return load().games[slug] ?? { best: 0, plays: 0 };
}

export function saveGuestGame(slug: string, score: number): { isRecord: boolean; previousBest: number | null } {
  const data = load();
  const current = data.games[slug] ?? { best: 0, plays: 0 };
  const previousBest = current.plays > 0 ? current.best : null;
  data.games[slug] = { best: Math.max(current.best, score), plays: current.plays + 1 };
  save(data);
  return { isRecord: score > 0 && (previousBest === null || score > previousBest), previousBest };
}

const NAME_KEY = 'mt.guest.name';

/** Apodo de invitado para las carreras (se genera uno la primera vez). */
export function guestNickname(prefix: string): string {
  const stored = normalizeGuestName(readJson<string>(NAME_KEY, ''));
  if (stored) return stored;
  const generated = `${prefix} ${Math.floor(1000 + Math.random() * 9000)}`;
  writeJson(NAME_KEY, generated);
  return generated;
}

/** Guarda el apodo si es válido; devuelve el normalizado o null. */
export function setGuestNickname(raw: string): string | null {
  const name = normalizeGuestName(raw);
  if (name) writeJson(NAME_KEY, name);
  return name;
}

export function guestChallenge(id: string): GuestChallengeRecord | null {
  return load().challenges[id] ?? null;
}

/** Intento de desafío como invitado: se guarda solo en este navegador (sin ranking ni XP). */
export function saveGuestChallenge(id: string, score: number, wpm: number, goalMet: boolean): GuestChallengeRecord & { improved: boolean } {
  const data = load();
  const current = data.challenges[id] ?? { bestScore: 0, bestWpm: 0, attempts: 0, completed: false };
  const improved = score > current.bestScore;
  const next: GuestChallengeRecord = {
    bestScore: Math.max(current.bestScore, score),
    bestWpm: improved ? wpm : current.bestWpm,
    attempts: current.attempts + 1,
    completed: current.completed || goalMet,
  };
  data.challenges[id] = next;
  save(data);
  return { ...next, improved };
}

export function clearGuestData(): void {
  removeKey(KEY);
}
