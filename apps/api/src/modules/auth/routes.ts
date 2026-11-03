import type { FastifyInstance, FastifyReply } from 'fastify';
import type { AppConfig } from '../../config/env.js';
import { parse } from '../../lib/validation.js';
import { SESSION_COOKIE, requireUser, sessionCookieOptions } from '../../plugins/session.js';
import type { AuthService } from './service.js';
import { ChangePasswordSchema, DeleteAccountSchema, LoginSchema, RegisterSchema } from './schemas.js';

export function registerAuthRoutes(app: FastifyInstance, auth: AuthService, config: AppConfig): void {
  const authLimit = { rateLimit: { max: config.authRateLimitMax, timeWindow: '1 minute' } };
  const setSession = (reply: FastifyReply, token: string) =>
    reply.setCookie(SESSION_COOKIE, token, sessionCookieOptions(config.cookieSecure, config.sessionTtlDays * 86400));

  app.post('/api/v1/auth/register', { config: authLimit }, async (request, reply) => {
    const input = parse(RegisterSchema, request.body);
    const session = await auth.register(input, request.headers['user-agent'] ?? null);
    setSession(reply, session.token);
    return reply.status(201).send({ user: await auth.me(session.userId) });
  });

  app.post('/api/v1/auth/login', { config: authLimit }, async (request, reply) => {
    const { identifier, password } = parse(LoginSchema, request.body);
    const session = await auth.login(identifier, password, request.headers['user-agent'] ?? null);
    setSession(reply, session.token);
    return { user: await auth.me(session.userId) };
  });

  app.post('/api/v1/auth/logout', async (request, reply) => {
    if (request.user) await auth.logout(request.user.sessionId);
    reply.clearCookie(SESSION_COOKIE, { path: '/' });
    return reply.status(204).send();
  });

  /** Devuelve el usuario actual o null (invitado). También emite la cookie CSRF. */
  app.get('/api/v1/auth/me', async (request) => ({ user: request.user ? await auth.me(request.user.id) : null }));

  app.post('/api/v1/me/password', { config: authLimit }, async (request, reply) => {
    const user = requireUser(request);
    const input = parse(ChangePasswordSchema, request.body);
    await auth.changePassword(user.id, user.sessionId, input.currentPassword, input.newPassword);
    return reply.status(204).send();
  });

  app.delete('/api/v1/me', { config: authLimit }, async (request, reply) => {
    const user = requireUser(request);
    const { password } = parse(DeleteAccountSchema, request.body);
    await auth.deleteAccount(user.id, password);
    reply.clearCookie(SESSION_COOKIE, { path: '/' });
    return reply.status(204).send();
  });
}
