/**
 * Rankings calculados exclusivamente con resultados reales y verificados
 * (pruebas clasificatorias, estado `valid`). Se guardan como instantáneas en
 * la tabla `leaderboards` y se recalculan cuando superan el TTL configurado.
 */
import { RANKED_DURATIONS } from '@manitype/core';
import type { Db } from '../../db/adapter.js';
import { periodBounds } from '../challenges/service.js';
import * as repo from './repository.js';

export const BOARD_SIZE = 100;

export interface BoardQuery {
  type: repo.BoardType;
  language: string;
  duration: number;
  period: repo.BoardPeriod;
}

function periodStart(period: repo.BoardPeriod, now: Date): Date {
  if (period === 'all') return new Date(0);
  return periodBounds(period === 'weekly' ? 'weekly' : 'monthly', now).start;
}

export class LeaderboardsService {
  constructor(
    private readonly db: Db,
    private readonly ttlSeconds: number,
  ) {}

  async board(query: BoardQuery, viewerUsername: string | null, now = new Date()) {
    // El ranking de nivel (XP) es global e histórico.
    const normalized: BoardQuery =
      query.type === 'xp' ? { type: 'xp', language: 'all', duration: 0, period: 'all' } : query;
    const since = periodStart(normalized.period, now);
    const key: repo.SnapshotKey = { ...normalized, periodStart: since.toISOString().slice(0, 10) };

    const cached = await repo.readSnapshot(this.db, key);
    let entries: repo.BoardEntry[];
    let computedAt: Date;
    if (cached && now.getTime() - new Date(cached.computed_at).getTime() < this.ttlSeconds * 1000) {
      entries = cached.entries;
      computedAt = new Date(cached.computed_at);
    } else {
      entries = await repo.computeBoard(this.db, normalized.type, normalized.language, normalized.duration, since, BOARD_SIZE);
      computedAt = await repo.writeSnapshot(this.db, key, entries);
    }
    const me = viewerUsername ? (entries.find((e) => e.username === viewerUsername) ?? null) : null;
    return { ...normalized, periodStart: key.periodStart, computedAt, entries, me, minTestsForAccuracy: repo.MIN_TESTS_FOR_ACCURACY };
  }

  /** Récords históricos: los 3 mejores de cada duración clasificatoria. */
  async records(language: string) {
    const result: Record<string, repo.BoardEntry[]> = {};
    for (const duration of RANKED_DURATIONS) {
      const board = await this.board({ type: 'speed', language, duration, period: 'all' }, null);
      result[String(duration)] = board.entries.slice(0, 3);
    }
    return result;
  }
}
