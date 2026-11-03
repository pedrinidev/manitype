/**
 * Videojuegos: catálogo administrable y resultados con validación de
 * plausibilidad (docs/modules.md). Los juegos no alimentan los rankings de pruebas.
 */
import { validateGameResult, xpForGame, type GameResultInput } from '@manitype/core';
import type { Db } from '../../db/adapter.js';
import { forbidden, notFound, unprocessable } from '../../lib/errors.js';
import { insertSecurityEvent } from '../audit/repository.js';
import { periodBounds } from '../challenges/service.js';
import type { GamificationService } from '../gamification/service.js';
import * as repo from './repository.js';

export class GamesService {
  constructor(
    private readonly db: Db,
    private readonly gamification: GamificationService,
  ) {}

  async list(userId: string | null) {
    const games = await repo.listGames(this.db, true);
    const records = userId ? await repo.userRecords(this.db, userId) : [];
    return games.map((g) => ({
      slug: g.slug,
      name: g.name,
      description: g.description,
      config: g.config,
      myBest: records.find((r) => r.slug === g.slug)?.best ?? null,
      myPlays: records.find((r) => r.slug === g.slug)?.plays ?? 0,
    }));
  }

  async submit(userId: string, slug: string, input: GameResultInput & { language: string }) {
    const game = await repo.findGame(this.db, slug);
    if (!game) throw notFound('game_not_found');
    if (!game.is_enabled) throw forbidden('game_disabled');
    const outcome = validateGameResult(input);
    if (outcome.status === 'rejected') {
      await insertSecurityEvent(this.db, { userId, eventType: 'game_result_rejected', severity: 'warning', details: { slug, flags: outcome.flags } });
      throw unprocessable('result_rejected', outcome.flags);
    }
    return this.db.transaction(async (tx) => {
      const previousBest = await repo.bestScore(tx, game.id, userId);
      const xp = xpForGame(input.score);
      const saved = await repo.insertGameResult(tx, {
        gameId: game.id,
        userId,
        language: input.language,
        score: input.score,
        levelReached: input.levelReached,
        wpm: input.wpm,
        accuracy: input.accuracy,
        durationMs: input.durationMs,
        wordsTyped: input.wordsTyped,
        xpAwarded: xp,
      });
      const progress = await this.gamification.recordActivity(tx, userId, xp);
      return {
        result: { id: saved.id, score: input.score, createdAt: saved.created_at, xpAwarded: xp },
        isRecord: input.score > 0 && (previousBest === null || input.score > previousBest),
        previousBest,
        progress,
      };
    });
  }

  async leaderboard(slug: string, period: 'all' | 'weekly' | 'monthly') {
    const game = await repo.findGame(this.db, slug);
    if (!game) throw notFound('game_not_found');
    const since = period === 'all' ? new Date(0) : periodBounds(period, new Date()).start;
    return { slug, period, entries: await repo.gameBoard(this.db, game.id, since, 50) };
  }
}
