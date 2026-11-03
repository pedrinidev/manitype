import { LANGUAGES } from '@manitype/core';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { parse } from '../../lib/validation.js';
import type { AcademyService } from './service.js';

const CoursesQuery = z.object({ language: z.enum(LANGUAGES).optional() });
const SlugParams = z.object({ slug: z.string().regex(/^[a-z0-9-]{1,64}$/) });
const IdParams = z.object({ id: z.coerce.number().int().positive() });

/** Rutas públicas: los invitados pueden aprender; el progreso solo se adjunta si hay sesión. */
export function registerAcademyRoutes(app: FastifyInstance, academy: AcademyService): void {
  app.get('/api/v1/courses', async (request) => {
    const { language } = parse(CoursesQuery, request.query);
    return { courses: await academy.courses(language ?? null, request.user?.id ?? null) };
  });

  app.get('/api/v1/courses/:slug', async (request) => {
    const { slug } = parse(SlugParams, request.params);
    return { course: await academy.course(slug, request.user?.id ?? null) };
  });

  app.get('/api/v1/lessons/:id', async (request) => {
    const { id } = parse(IdParams, request.params);
    return { lesson: await academy.lesson(id, request.user?.id ?? null) };
  });
}
