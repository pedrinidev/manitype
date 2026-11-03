import { LANGUAGES, TEST_KINDS, TEST_MODES } from '@manitype/core';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { parse } from '../../lib/validation.js';
import { requireUser } from '../../plugins/session.js';
import type { PlatformService } from '../platform/service.js';
import type { StatsService } from './service.js';

const FilterQuery = z.object({
  language: z.enum(LANGUAGES).optional(),
  mode: z.enum(TEST_MODES).optional(),
  kind: z.enum(TEST_KINDS).optional(),
  from: z.iso.datetime({ offset: true }).or(z.iso.date()).optional(),
  to: z.iso.datetime({ offset: true }).or(z.iso.date()).optional(),
});
const EvolutionQuery = FilterQuery.extend({ granularity: z.enum(['day', 'week', 'month']).default('day') });
const LanguageQuery = z.object({ language: z.enum(LANGUAGES).default('es') });

export function registerStatsRoutes(app: FastifyInstance, stats: StatsService, platform: PlatformService): void {
  app.get('/api/v1/me/stats/summary', async (request) => {
    const user = requireUser(request);
    return { summary: await stats.summary(user.id, parse(FilterQuery, request.query)) };
  });

  app.get('/api/v1/me/stats/evolution', async (request) => {
    const user = requireUser(request);
    const { granularity, ...filter } = parse(EvolutionQuery, request.query);
    return { granularity, points: await stats.evolution(user.id, filter, granularity) };
  });

  app.get('/api/v1/me/stats/keys', async (request) => {
    const user = requireUser(request);
    const { language } = parse(LanguageQuery, request.query);
    return { keys: await stats.keys(user.id, language) };
  });

  app.get('/api/v1/me/training', async (request) => {
    const user = requireUser(request);
    const { language } = parse(LanguageQuery, request.query);
    return { report: await stats.training(user.id, language) };
  });

  /** Estadísticas generales públicas (portada). */
  app.get('/api/v1/stats/global', async () => ({ stats: await platform.publicStats() }));

  app.get('/api/v1/settings/public', async () => {
    const settings = await platform.allSettings();
    return { settings: { announcement: settings.announcement, registrationOpen: settings.registration_open, racesEnabled: settings.races_enabled } };
  });
}
