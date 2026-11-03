import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { parse } from '../../lib/validation.js';
import { requireUser } from '../../plugins/session.js';
import type { AuthService } from '../auth/service.js';
import { USERNAME_PATTERN } from '../auth/schemas.js';
import { UpdateProfileSchema, UpdateSettingsSchema } from './schemas.js';
import type { UsersService } from './service.js';

const UsernameParams = z.object({ username: z.string().regex(USERNAME_PATTERN) });

export function registerUserRoutes(app: FastifyInstance, users: UsersService, auth: AuthService): void {
  app.get('/api/v1/users/:username', async (request) => {
    const { username } = parse(UsernameParams, request.params);
    return { profile: await users.publicProfile(username, request.user?.id ?? null) };
  });

  app.patch('/api/v1/me/profile', async (request) => {
    const user = requireUser(request);
    await users.updateProfile(user.id, parse(UpdateProfileSchema, request.body));
    return { user: await auth.me(user.id) };
  });

  app.put('/api/v1/me/settings', async (request) => {
    const user = requireUser(request);
    await users.updateSettings(user.id, parse(UpdateSettingsSchema, request.body));
    return { user: await auth.me(user.id) };
  });
}
