/**
 * Protección CSRF: cookie `SameSite=Strict` legible por JS + cabecera
 * `X-CSRF-Token` con el mismo valor (double submit) y comprobación de Origin
 * en todas las peticiones que modifican estado.
 */
import type { FastifyInstance } from 'fastify';
import { randomToken, safeEqual } from '../lib/crypto.js';
import { forbidden } from '../lib/errors.js';

export const CSRF_COOKIE = 'mt_csrf';
export const CSRF_HEADER = 'x-csrf-token';
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export function isAllowedOrigin(origin: string | undefined, allowed: readonly string[]): boolean {
  return origin === undefined || allowed.includes(origin);
}

export function registerCsrf(app: FastifyInstance, options: { origins: string[]; cookieSecure: boolean }): void {
  app.addHook('onRequest', async (request, reply) => {
    if (!request.url.startsWith('/api')) return;
    const cookie = request.cookies[CSRF_COOKIE];
    if (!cookie) {
      reply.setCookie(CSRF_COOKIE, randomToken(24), {
        path: '/',
        httpOnly: false,
        sameSite: 'strict',
        secure: options.cookieSecure,
        maxAge: 60 * 60 * 24 * 365,
      });
    }
    if (SAFE_METHODS.has(request.method)) return;

    if (!isAllowedOrigin(request.headers.origin, options.origins)) throw forbidden('bad_origin');
    const header = request.headers[CSRF_HEADER];
    if (!cookie || typeof header !== 'string' || !safeEqual(cookie, header)) throw forbidden('csrf_failed');
  });
}
