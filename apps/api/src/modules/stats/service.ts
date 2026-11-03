import { analyzeTraining, type LanguageCode } from '@manitype/core';
import type { Db } from '../../db/adapter.js';
import * as repo from './repository.js';

const round2 = (v: number | null): number | null => (v === null ? null : Math.round(v * 100) / 100);

export class StatsService {
  constructor(private readonly db: Db) {}

  async summary(userId: string, filter: repo.StatsFilter) {
    const s = await repo.summary(this.db, userId, filter);
    return {
      tests: s.tests,
      avgWpm: round2(s.avg_wpm),
      bestWpm: round2(s.best_wpm),
      avgAccuracy: round2(s.avg_accuracy),
      bestAccuracy: round2(s.best_accuracy),
      avgConsistency: round2(s.avg_consistency),
      keystrokes: s.keystrokes,
      words: Math.floor(s.correct_chars / 5),
      errors: s.errors,
      practiceSeconds: Math.round(s.practice_ms / 1000),
      byLanguage: await repo.breakdown(this.db, userId, filter, 'language'),
      byMode: await repo.breakdown(this.db, userId, filter, 'mode'),
      byKind: await repo.breakdown(this.db, userId, filter, 'kind'),
    };
  }

  evolution(userId: string, filter: repo.StatsFilter, granularity: 'day' | 'week' | 'month') {
    return repo.evolution(this.db, userId, filter, granularity);
  }

  async keys(userId: string, language: LanguageCode) {
    const rows = await repo.itemStats(this.db, userId, language, 'key', 200);
    return rows.map((r) => ({
      item: r.item,
      attempts: r.attempts,
      errors: r.errors,
      errorRate: r.attempts ? r.errors / r.attempts : 0,
      avgLatencyMs: r.attempts ? r.total_latency_ms / r.attempts : null,
    }));
  }

  /** Informe de entrenamiento inteligente basado en datos reales almacenados. */
  async training(userId: string, language: LanguageCode) {
    const toStat = (r: { item: string; attempts: number; errors: number; total_latency_ms: number }) => ({
      item: r.item,
      attempts: r.attempts,
      errors: r.errors,
      totalLatencyMs: r.total_latency_ms,
    });
    const [keys, bigrams, words, recent] = await Promise.all([
      repo.itemStats(this.db, userId, language, 'key', 200),
      repo.itemStats(this.db, userId, language, 'bigram', 500),
      repo.itemStats(this.db, userId, language, 'word', 1000),
      repo.recentResults(this.db, userId, language, 20),
    ]);
    return analyzeTraining({
      keys: keys.map(toStat),
      bigrams: bigrams.map(toStat),
      words: words.map(toStat),
      recent: recent.map((r) => ({ wpm: r.wpm, accuracy: r.accuracy, createdAt: new Date(r.created_at).toISOString() })),
    });
  }
}
