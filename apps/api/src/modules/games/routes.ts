import { LANGUAGES } from '@manitype/core';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { parse } from '../../lib/validation.js';
import { requireUser } from '../../plugins/session.js';
import type { GamesService } from './service.js';

const SlugParams = z.object({ slug: z.string().regex(/^[a-z0-9-]{1,48}$/) });
const GameResultSchema = z
  .object({
    language: z.enum(LANGUAGES),
    score: z.number().int().min(0).max(10_000_000),
    durationMs: z.number().int().min(1000).max(2 * 60 * 60 * 1000),
    wordsTyped: z.number().int().min(0).max(100_000),
    charsTyped: z.number().int().min(0).max(1_000_000),
    wpm: z.number().min(0).max(1000),
    accuracy: z.number().min(0).max(100),
    levelReached: z.number().int().min(1).max(1000),
  })
  .strict();
const PeriodQuery = z.object({ period: z.enum(['all', 'weekly', 'monthly']).default('all') });

export function registerGameRoutes(app: FastifyInstance, games: GamesService): void {
  app.get('/api/v1/games', async (request) => ({ games: await games.list(request.user?.id ?? null) }));

  app.post('/api/v1/games/:slug/results', { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } }, async (request, reply) => {
    const user = requireUser(request);
    const { slug } = parse(SlugParams, request.params);
    const outcome = await games.submit(user.id, slug, parse(GameResultSchema, request.body));
    return reply.status(201).send(outcome);
  });

  app.get('/api/v1/games/:slug/leaderboard', async (request) => {
    const { slug } = parse(SlugParams, request.params);
    const { period } = parse(PeriodQuery, request.query);
    return { leaderboard: await games.leaderboard(slug, period) };
  });
}
