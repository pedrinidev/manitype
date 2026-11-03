import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { parse } from '../../lib/validation.js';
import { requireUser } from '../../plugins/session.js';
import { CreateTestSchema, ResultsQuery, SubmitResultSchema } from './schemas.js';
import type { TestsService } from './service.js';

const IdParams = z.object({ id: z.uuid() });

export function registerTestRoutes(app: FastifyInstance, tests: TestsService): void {
  app.post('/api/v1/tests', { config: { rateLimit: { max: 120, timeWindow: '1 minute' } } }, async (request, reply) => {
    const user = requireUser(request);
    const test = await tests.create(user.id, parse(CreateTestSchema, request.body));
    return reply.status(201).send({ test });
  });

  app.post(
    '/api/v1/tests/:id/result',
    { bodyLimit: 1024 * 1024, config: { rateLimit: { max: 60, timeWindow: '1 minute' } } },
    async (request) => {
      const user = requireUser(request);
      const { id } = parse(IdParams, request.params);
      const { log } = parse(SubmitResultSchema, request.body);
      return tests.submit(user.id, id, log);
    },
  );

  app.get('/api/v1/me/results', async (request) => {
    const user = requireUser(request);
    return { results: await tests.list(user.id, parse(ResultsQuery, request.query)) };
  });
}
