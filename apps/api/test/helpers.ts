/**
 * Utilidades de pruebas de integración: aplicación real contra PostgreSQL
 * embebido (PGlite), migrada y sembrada, y un cliente HTTP con cookies.
 */
import type { Keystroke } from '@manitype/core';
import type { FastifyInstance, LightMyRequestResponse } from 'fastify';
import { buildApp, type BuildOptions, type Services } from '../src/app.js';
import { loadConfig, type AppConfig } from '../src/config/env.js';
import { createPgliteDb, type Db } from '../src/db/adapter.js';
import { migrate } from '../src/db/migrate.js';
import { seed } from '../src/db/seed/index.js';

export const ORIGIN = 'http://localhost:5173';
export const ADMIN = { username: 'root', email: 'root@test.dev', password: 'Root-Pass-123' };

export interface TestContext {
  app: FastifyInstance;
  db: Db;
  services: Services;
  config: AppConfig;
  close(): Promise<void>;
}

export async function createTestApp(overrides: Record<string, string> = {}, options: BuildOptions = {}): Promise<TestContext> {
  const config = loadConfig({
    NODE_ENV: 'test',
    DB_DRIVER: 'pglite',
    PASSWORD_SCRYPT_COST: '10',
    LEADERBOARD_TTL_SECONDS: '0',
    RATE_LIMIT_MAX: '100000',
    AUTH_RATE_LIMIT_MAX: '100000',
    APP_ORIGINS: ORIGIN,
    ...overrides,
  });
  const db = await createPgliteDb();
  await migrate(db);
  await seed(db, { scryptCost: config.scryptCost, seedAdmin: ADMIN });
  const { app, services } = await buildApp(config, db, options);
  await app.ready();
  return {
    app,
    db,
    services,
    config,
    close: async () => {
      await app.close();
      await db.close();
    },
  };
}

/** Cliente con tarro de cookies que imita al navegador (cookie CSRF + cabecera). */
export class Client {
  readonly cookies = new Map<string, string>();

  constructor(private readonly app: FastifyInstance) {}

  async request(method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', url: string, body?: unknown, headers: Record<string, string> = {}): Promise<LightMyRequestResponse> {
    if (method !== 'GET' && !this.cookies.has('mt_csrf')) await this.request('GET', '/api/v1/auth/me');
    const cookieHeader = [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; ');
    const response = await this.app.inject({
      method,
      url,
      ...(body !== undefined ? { payload: body as object } : {}),
      headers: {
        origin: ORIGIN,
        ...(cookieHeader ? { cookie: cookieHeader } : {}),
        ...(this.cookies.has('mt_csrf') ? { 'x-csrf-token': this.cookies.get('mt_csrf')! } : {}),
        ...headers,
      },
    });
    for (const cookie of response.cookies as { name: string; value: string; maxAge?: number; expires?: Date }[]) {
      const expired = cookie.maxAge === 0 || (cookie.expires && cookie.expires.getTime() < Date.now()) || cookie.value === '';
      if (expired) this.cookies.delete(cookie.name);
      else this.cookies.set(cookie.name, cookie.value);
    }
    return response;
  }

  get = (url: string) => this.request('GET', url);
  post = (url: string, body?: unknown) => this.request('POST', url, body ?? {});
  put = (url: string, body?: unknown) => this.request('PUT', url, body ?? {});
  patch = (url: string, body?: unknown) => this.request('PATCH', url, body ?? {});
  del = (url: string, body?: unknown) => this.request('DELETE', url, body ?? {});
}

let counter = 0;
export async function registerUser(app: FastifyInstance, name?: string): Promise<{ client: Client; id: string; username: string }> {
  counter++;
  const username = name ?? `user_${counter}_${Math.floor(Math.random() * 1e6)}`;
  const client = new Client(app);
  const res = await client.post('/api/v1/auth/register', { username, email: `${username}@test.dev`, password: 'Secret-Pass-1' });
  if (res.statusCode !== 201) throw new Error(`registro fallido: ${res.statusCode} ${res.body}`);
  return { client, id: res.json().user.id as string, username };
}

export async function loginAdmin(app: FastifyInstance): Promise<Client> {
  const client = new Client(app);
  const res = await client.post('/api/v1/auth/login', { identifier: ADMIN.username, password: ADMIN.password });
  if (res.statusCode !== 200) throw new Error(`login admin fallido: ${res.body}`);
  return client;
}

/**
 * Registro de pulsaciones humano para `text`, con ritmo irregular realista.
 * `errorsAt` inserta un error corregido (letra incorrecta + retroceso) en esas posiciones.
 */
export function humanLog(text: string, baseInterval = 150, errorsAt: number[] = []): Keystroke[] {
  const log: Keystroke[] = [];
  let t = 0;
  const step = (i: number) => baseInterval + ((i * 37) % 60) - 30;
  [...text].forEach((char, i) => {
    if (errorsAt.includes(i)) {
      log.push([t, char === 'x' ? 'z' : 'x']);
      t += step(i);
      log.push([t, '\b']);
      t += step(i + 1);
    }
    log.push([t, char]);
    t += step(i + 2);
  });
  return log;
}

export function json<T = Record<string, unknown>>(res: LightMyRequestResponse): T {
  return res.json() as T;
}
