import { LANGUAGES, RANKED_DURATIONS } from '@manitype/core';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { parse } from '../../lib/validation.js';
import type { ChallengesService } from '../challenges/service.js';
import type { LeaderboardsService } from './service.js';

const BoardQuery = z.object({
  type: z.enum(['speed', 'accuracy', 'score', 'xp']).default('speed'),
  language: z.enum(LANGUAGES).default('es'),
  duration: z.coerce
    .number()
    .refine((v) => (RANKED_DURATIONS as readonly number[]).includes(v), 'invalid_duration')
    .default(60),
  period: z.enum(['all', 'weekly', 'monthly']).default('all'),
});
const LanguageQuery = z.object({ language: z.enum(LANGUAGES).default('es') });
const IdParams = z.object({ id: z.uuid() });

export function registerCompetitionRoutes(app: FastifyInstance, boards: LeaderboardsService, challenges: ChallengesService): void {
  app.get('/api/v1/leaderboards', async (request) => {
    const query = parse(BoardQuery, request.query);
    return { leaderboard: await boards.board(query, request.user?.username ?? null) };
  });

  app.get('/api/v1/records', async (request) => {
    const { language } = parse(LanguageQuery, request.query);
    return { language, records: await boards.records(language) };
  });

  app.get('/api/v1/challenges', async (request) => {
    const { language } = parse(LanguageQuery, request.query);
    return { challenges: await challenges.current(language, request.user?.id ?? null) };
  });

  app.get('/api/v1/challenges/:id', async (request) => {
    const { id } = parse(IdParams, request.params);
    return { challenge: await challenges.detail(id, request.user?.id ?? null) };
  });
}
