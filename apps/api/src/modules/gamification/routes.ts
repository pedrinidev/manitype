import type { FastifyInstance } from 'fastify';
import type { GamificationService } from './service.js';

export function registerGamificationRoutes(app: FastifyInstance, gamification: GamificationService): void {
  /** Catálogo de logros; con sesión incluye desbloqueos y progreso real. */
  app.get('/api/v1/achievements', async (request) => ({ achievements: await gamification.catalog(request.user?.id ?? null) }));
}
