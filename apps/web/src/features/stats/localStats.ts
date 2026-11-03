/**
 * Estadísticas de invitados calculadas en el navegador con el mismo formato
 * que devuelve la API, para que la vista sea idéntica.
 */
import { analyzeTraining, type LanguageCode, type TrainingReport } from '@manitype/core';
import { guestItemStats, guestResults, type GuestResult } from '../../app/guestData';
import type { StatsFilter } from '../../services/api';
import type { Breakdown, EvolutionPoint, KeyStatRow, ResultRow, StatsSummary } from '../../services/types';

function filtered(filter: StatsFilter): GuestResult[] {
  return guestResults().filter(
    (r) =>
      (!filter.language || r.language === filter.language) &&
      (!filter.mode || r.mode === filter.mode) &&
      (!filter.kind || r.kind === filter.kind) &&
      (!filter.from || r.createdAt >= filter.from),
  );
}

const avg = (values: number[]) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0);

function breakdown(results: GuestResult[], key: (r: GuestResult) => string): Breakdown[] {
  const groups = new Map<string, GuestResult[]>();
  for (const r of results) groups.set(key(r), [...(groups.get(key(r)) ?? []), r]);
  return [...groups].map(([k, list]) => ({
    key: k,
    tests: list.length,
    avg_wpm: avg(list.map((r) => r.metrics.wpm)),
    best_wpm: Math.max(...list.map((r) => r.metrics.wpm)),
    avg_accuracy: avg(list.map((r) => r.metrics.accuracy)),
  })).sort((a, b) => b.tests - a.tests);
}

export function localSummary(filter: StatsFilter): StatsSummary {
  const results = filtered(filter);
  const metrics = results.map((r) => r.metrics);
  const consistencies = metrics.map((m) => m.consistency).filter((c): c is number => c !== null);
  return {
    tests: results.length,
    avgWpm: avg(metrics.map((m) => m.wpm)),
    bestWpm: Math.max(0, ...metrics.map((m) => m.wpm)),
    avgAccuracy: avg(metrics.map((m) => m.accuracy)),
    bestAccuracy: Math.max(0, ...metrics.map((m) => m.accuracy)),
    avgConsistency: consistencies.length ? avg(consistencies) : null,
    keystrokes: metrics.reduce((a, m) => a + m.typedKeystrokes, 0),
    words: Math.floor(metrics.reduce((a, m) => a + m.correctChars, 0) / 5),
    errors: metrics.reduce((a, m) => a + m.errors, 0),
    practiceSeconds: Math.round(metrics.reduce((a, m) => a + m.elapsedMs, 0) / 1000),
    byLanguage: breakdown(results, (r) => r.language),
    byMode: breakdown(results, (r) => r.mode),
    byKind: breakdown(results, (r) => r.kind),
  };
}

function bucketOf(iso: string, granularity: 'day' | 'week' | 'month'): string {
  const d = new Date(iso);
  if (granularity === 'month') return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-01`;
  if (granularity === 'week') {
    const monday = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - ((d.getUTCDay() + 6) % 7)));
    return monday.toISOString().slice(0, 10);
  }
  return d.toISOString().slice(0, 10);
}

export function localEvolution(filter: StatsFilter, granularity: 'day' | 'week' | 'month'): EvolutionPoint[] {
  const groups = new Map<string, GuestResult[]>();
  for (const r of filtered(filter)) {
    const key = bucketOf(r.createdAt, granularity);
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }
  return [...groups]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([bucket, list]) => ({
      bucket,
      tests: list.length,
      avg_wpm: avg(list.map((r) => r.metrics.wpm)),
      best_wpm: Math.max(...list.map((r) => r.metrics.wpm)),
      avg_accuracy: avg(list.map((r) => r.metrics.accuracy)),
      practice_ms: list.reduce((a, r) => a + r.metrics.elapsedMs, 0),
    }));
}

export function localKeys(language: LanguageCode): KeyStatRow[] {
  return guestItemStats(language).keys.map((k) => ({
    item: k.item,
    attempts: k.attempts,
    errors: k.errors,
    errorRate: k.attempts ? k.errors / k.attempts : 0,
    avgLatencyMs: k.attempts && k.totalLatencyMs !== undefined ? k.totalLatencyMs / k.attempts : null,
  }));
}

export function localTraining(language: LanguageCode): TrainingReport {
  const recent = guestResults()
    .filter((r) => r.language === language && r.kind !== 'lesson' && r.metrics.elapsedMs >= 10000)
    .slice(0, 20)
    .map((r) => ({ wpm: r.metrics.wpm, accuracy: r.metrics.accuracy, createdAt: r.createdAt }));
  return analyzeTraining({ ...guestItemStats(language), recent });
}

export function localRecent(filter: StatsFilter): ResultRow[] {
  return filtered(filter).slice(0, 20).map((r) => ({
    id: r.id,
    language: r.language,
    kind: r.kind,
    mode: r.mode,
    duration_seconds: r.durationSeconds,
    wpm: r.metrics.wpm,
    raw_wpm: r.metrics.rawWpm,
    cpm: r.metrics.cpm,
    accuracy: r.metrics.accuracy,
    consistency: r.metrics.consistency,
    correct_chars: r.metrics.correctChars,
    errors: r.metrics.errors,
    elapsed_ms: r.metrics.elapsedMs,
    score: r.metrics.score,
    is_ranked: false,
    status: 'valid',
    created_at: r.createdAt,
  }));
}
