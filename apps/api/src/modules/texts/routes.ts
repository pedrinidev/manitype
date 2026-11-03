import { LANGUAGES } from '@manitype/core';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { Db } from '../../db/adapter.js';
import { randomSeedInt } from '../../lib/crypto.js';
import { parse } from '../../lib/validation.js';
import { pickTexts } from './repository.js';

const RandomTextsQuery = z.object({
  language: z.enum(LANGUAGES),
  type: z.enum(['phrase', 'paragraph']),
  difficulty: z.enum(['easy', 'medium', 'hard']).optional(),
  count: z.coerce.number().int().min(1).max(30).default(10),
});

/** Textos públicos (usados por invitados en los modos frases/textos). */
export function registerTextRoutes(app: FastifyInstance, db: Db): void {
  app.get('/api/v1/texts/random', async (request) => {
    const query = parse(RandomTextsQuery, request.query);
    const texts = await pickTexts(db, { ...query, seed: randomSeedInt(), limit: query.count });
    return {
      texts: texts.map((t) => ({
        id: t.id,
        title: t.title,
        content: t.content,
        difficulty: t.difficulty,
        topic: t.topic,
        attribution: t.source === 'licensed' ? t.attribution : null,
      })),
    };
  });
}
