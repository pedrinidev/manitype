/**
 * Sesión por cookie opaca (ADR-005). Resuelve `request.user` en cada petición
 * a la API/WebSocket y ofrece guardas de autenticación y rol.
 */
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { Role } from '@manitype/core';
import type { Db } from '../db/adapter.js';
import { sha256 } from '../lib/crypto.js';
import { forbidden, unauthorized } from '../lib/errors.js';

export const SESSION_COOKIE = 'mt_session';
const TOUCH_INTERVAL_MS = 60 * 60 * 1000;

export interface AuthUser {
  id: string;
  username: string;
  role: Role;
  sessionId: string;
}

declare module 'fastify' {
  interface FastifyRequest {
    user: AuthUser | null;
  }
}

export interface SessionOptions {
  db: Db;
  ttlDays: number;
  cookieSecure: boolean;
}

export function sessionCookieOptions(secure: boolean, maxAgeSeconds: number) {
  return { path: '/', httpOnly: true, sameSite: 'lax' as const, secure, maxAge: maxAgeSeconds };
}

export function registerSession(app: FastifyInstance, { db, ttlDays, cookieSecure }: SessionOptions): void {
  app.decorateRequest('user', null);

  app.addHook('onRequest', async (request: FastifyRequest, reply: FastifyReply) => {
    request.user = null;
    if (!request.url.startsWith('/api') && !request.url.startsWith('/ws')) return;
    const token = request.cookies[SESSION_COOKIE];
    if (!token) return;
    const { rows } = await db.query<{
      session_id: string;
      last_seen_at: Date;
      user_id: string;
      username: string;
      role: Role;
      status: string;
    }>(
      `SELECT s.id AS session_id, s.last_seen_at, u.id AS user_id, u.username, u.role, u.status
         FROM sessions s JOIN users u ON u.id = s.user_id
        WHERE s.token_hash = $1 AND s.expires_at > now()`,
      [sha256(token)],
    );
    const row = rows[0];
    if (!row || row.status !== 'active') {
      reply.clearCookie(SESSION_COOKIE, { path: '/' });
      return;
    }
    request.user = { id: row.user_id, username: row.username, role: row.role, sessionId: row.session_id };
    if (Date.now() - new Date(row.last_seen_at).getTime() > TOUCH_INTERVAL_MS) {
      await db.query(
        `UPDATE sessions SET last_seen_at = now(), expires_at = now() + make_interval(days => $2) WHERE id = $1`,
        [row.session_id, ttlDays],
      );
      reply.setCookie(SESSION_COOKIE, token, sessionCookieOptions(cookieSecure, ttlDays * 86400));
    }
  });
}

export function requireUser(request: FastifyRequest): AuthUser {
  if (!request.user) throw unauthorized();
  return request.user;
}

const ROLE_RANK: Record<Role, number> = { user: 0, editor: 1, admin: 2, superadmin: 3 };

export function hasRole(role: Role, minimum: Role): boolean {
  return ROLE_RANK[role] >= ROLE_RANK[minimum];
}

/** Exige un rol mínimo (editor < admin < superadmin). */
export function requireRole(request: FastifyRequest, minimum: Role): AuthUser {
  const user = requireUser(request);
  if (!hasRole(user.role, minimum)) throw forbidden('insufficient_role');
  return user;
}
