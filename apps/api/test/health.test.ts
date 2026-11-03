import { describe, expect, it } from 'vitest';
import { createTestApp } from './helpers.js';

describe('salud del servicio', () => {
  it('responde 200 con la base de datos disponible y 503 si no responde', async () => {
    const ctx = await createTestApp();
    const ok = await ctx.app.inject({ method: 'GET', url: '/api/health' });
    expect(ok.statusCode).toBe(200);
    expect(ok.json()).toEqual({ status: 'ok', db: 'pglite' });
    // Base de datos caída: el HEALTHCHECK de Docker debe enterarse.
    await ctx.db.close();
    const down = await ctx.app.inject({ method: 'GET', url: '/api/health' });
    expect(down.statusCode).toBe(503);
    expect(down.json().status).toBe('error');
    await ctx.app.close();
  });
});
