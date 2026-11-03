/**
 * Identidad de invitado para las carreras (ADR-010): un token aleatorio en una
 * cookie HttpOnly. El servidor no guarda nada; solo usa el hash del token como
 * clave del participante, de modo que un invitado conserva su plaza al
 * recargar la página o abrir otra pestaña, igual que un usuario registrado.
 */
import type { FastifyReply, FastifyRequest } from 'fastify';
import { randomToken, sha256 } from '../../lib/crypto.js';
import { sessionCookieOptions } from '../../plugins/session.js';

export const GUEST_COOKIE = 'mt_guest';
const GUEST_TTL_SECONDS = 30 * 24 * 60 * 60;
/** randomToken(24) produce 32 caracteres base64url. */
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{32}$/;

const guestKey = (token: string) => `guest:${sha256(token).slice(0, 32)}`;

/** Clave de participante del invitado, o null si no tiene cookie válida. */
export function guestIdFrom(request: FastifyRequest): string | null {
  const token = request.cookies[GUEST_COOKIE];
  return token && TOKEN_PATTERN.test(token) ? guestKey(token) : null;
}

/** Devuelve la clave del invitado y crea su cookie si aún no la tiene. */
export function ensureGuest(request: FastifyRequest, reply: FastifyReply, cookieSecure: boolean): string {
  const existing = guestIdFrom(request);
  if (existing) return existing;
  const token = randomToken(24);
  reply.setCookie(GUEST_COOKIE, token, sessionCookieOptions(cookieSecure, GUEST_TTL_SECONDS));
  return guestKey(token);
}
