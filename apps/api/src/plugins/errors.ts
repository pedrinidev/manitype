import type { FastifyError, FastifyInstance } from 'fastify';
import { AppError } from '../lib/errors.js';

interface ErrorBody {
  error: { code: string; details?: unknown };
}

/** Respuesta de error uniforme: { error: { code, details? } }. Nunca expone trazas. */
export function registerErrorHandler(app: FastifyInstance): void {
  app.setErrorHandler((error: FastifyError | AppError, request, reply) => {
    if (error instanceof AppError) {
      const body: ErrorBody = { error: { code: error.code, ...(error.details !== undefined ? { details: error.details } : {}) } };
      return reply.status(error.status).send(body);
    }
    const status = typeof error.statusCode === 'number' ? error.statusCode : 500;
    if (status === 429) return reply.status(429).send({ error: { code: 'rate_limited' } });
    if (status === 413) return reply.status(413).send({ error: { code: 'payload_too_large' } });
    if (status >= 400 && status < 500) {
      return reply.status(status).send({ error: { code: error.code === 'FST_ERR_CTP_INVALID_MEDIA_TYPE' ? 'unsupported_media_type' : 'bad_request' } });
    }
    request.log.error({ err: error }, 'Error no controlado');
    return reply.status(500).send({ error: { code: 'internal_error' } });
  });
}

/** 404 en JSON (cuando no se sirve la web desde la API). */
export function registerJsonNotFound(app: FastifyInstance): void {
  app.setNotFoundHandler((_request, reply) => reply.status(404).send({ error: { code: 'not_found' } }));
}
