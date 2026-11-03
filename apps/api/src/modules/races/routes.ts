import { LANGUAGES, normalizeGuestName } from '@manitype/core';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { Db } from '../../db/adapter.js';
import { AppError, forbidden } from '../../lib/errors.js';
import { parse } from '../../lib/validation.js';
import { isAllowedOrigin } from '../../plugins/csrf.js';
import { requireUser } from '../../plugins/session.js';
import type { PlatformService } from '../platform/service.js';
import type { ClientMessage, RaceManager, RaceUser } from './manager.js';
import { ensureGuest, guestIdFrom } from './guest.js';
import { recentRaces } from './repository.js';

const CreateRoomSchema = z.object({ language: z.enum(LANGUAGES), isPrivate: z.boolean().default(false) }).strict();
const CodeParams = z.object({ code: z.string().regex(/^[A-Z2-9]{5}$/) });
const JoinQuery = z.object({ name: z.string().max(64).optional() });
const MessageSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('ready'), ready: z.boolean() }),
  z.object({ type: z.literal('start') }),
  z.object({ type: z.literal('progress'), position: z.number().int().min(0).max(20000), wpm: z.number().min(0).max(1000) }),
  z.object({ type: z.literal('finish'), log: z.array(z.unknown()).min(1).max(20000) }),
]);

export interface RaceRouteOptions {
  origins: string[];
  cookieSecure: boolean;
}

/**
 * Carreras: abiertas también a invitados (sin cuenta). Los invitados corren y
 * su llegada se valida igual, pero no se guardan en la base de datos ni
 * reciben XP (ver docs/security.md).
 */
export function registerRaceRoutes(app: FastifyInstance, races: RaceManager, platform: PlatformService, db: Db, { origins, cookieSecure }: RaceRouteOptions): void {
  const ensureEnabled = async () => {
    if (!(await platform.getSetting('races_enabled'))) throw forbidden('races_disabled');
  };

  app.get('/api/v1/races', async () => ({ rooms: races.listPublic() }));

  /** Prepara la identidad de invitado (cookie) antes de abrir el WebSocket. */
  app.post('/api/v1/races/guest', { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } }, async (request, reply) => {
    if (request.user) return { guest: false };
    ensureGuest(request, reply, cookieSecure);
    return { guest: true };
  });

  app.post('/api/v1/races', { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, async (request, reply) => {
    await ensureEnabled();
    const { language, isPrivate } = parse(CreateRoomSchema, request.body);
    const host = request.user
      ? { id: request.user.id, username: request.user.username, guest: false }
      : { id: ensureGuest(request, reply, cookieSecure), username: '', guest: true };
    return reply.status(201).send(races.create(host, language, isPrivate, request.ip));
  });

  app.get('/api/v1/me/races', async (request) => {
    const user = requireUser(request);
    return { races: await recentRaces(db, user.id, 20) };
  });

  app.get('/ws/races/:code', { websocket: true }, (socket, request) => {
    const fail = (code: string) => {
      socket.send(JSON.stringify({ type: 'error', code }));
      socket.close(4000, code);
    };
    // Protección CSWSH: el navegador siempre envía Origin en WebSocket.
    if (!isAllowedOrigin(request.headers.origin, origins)) return fail('bad_origin');
    const params = CodeParams.safeParse(request.params);
    if (!params.success) return fail('room_not_found');
    const { code } = params.data;
    let user: RaceUser;
    if (request.user) {
      user = { id: request.user.id, username: request.user.username, guest: false };
    } else {
      const guestId = guestIdFrom(request);
      if (!guestId) return fail('guest_required');
      const name = normalizeGuestName(JoinQuery.safeParse(request.query).data?.name);
      if (!name) return fail('invalid_guest_name');
      user = { id: guestId, username: name, guest: true };
    }

    try {
      races.join(code, user, socket);
    } catch (error) {
      return fail(error instanceof AppError ? error.code : 'internal_error');
    }

    socket.on('message', (raw: Buffer) => {
      let message: ClientMessage;
      try {
        const parsed = MessageSchema.safeParse(JSON.parse(raw.toString('utf8')));
        if (!parsed.success) return socket.send(JSON.stringify({ type: 'error', code: 'invalid_message' }));
        message = parsed.data;
      } catch {
        return socket.send(JSON.stringify({ type: 'error', code: 'invalid_message' }));
      }
      races.handle(code, user.id, message).catch((error: unknown) => {
        socket.send(JSON.stringify({ type: 'error', code: error instanceof AppError ? error.code : 'internal_error' }));
        if (!(error instanceof AppError)) request.log.error({ err: error }, 'Error en carrera');
      });
    });
    socket.on('close', () => races.leave(code, user.id, socket));
  });
}
