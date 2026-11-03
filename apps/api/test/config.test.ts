import { describe, expect, it } from 'vitest';
import { loadConfig } from '../src/config/env.js';

const base = { DB_DRIVER: 'pglite', SEED_ADMIN_USERNAME: 'admin', SEED_ADMIN_EMAIL: 'admin@example.com' };

describe('configuración', () => {
  it('exige una contraseña de superadministrador de al menos 12 caracteres', () => {
    expect(() => loadConfig({ ...base, SEED_ADMIN_PASSWORD: 'corta123' })).toThrow(/al menos 12/);
    expect(loadConfig({ ...base, SEED_ADMIN_PASSWORD: 'una-frase-larga-y-segura' }).seedAdmin?.username).toBe('admin');
  });

  it('en producción rechaza las contraseñas de ejemplo publicadas en el repositorio', () => {
    expect(() => loadConfig({ ...base, NODE_ENV: 'production', SEED_ADMIN_PASSWORD: 'cambia-esta-contraseña-larga' })).toThrow(/ejemplo/);
    expect(() =>
      loadConfig({ NODE_ENV: 'production', DB_DRIVER: 'pg', DATABASE_URL: 'postgres://manitype:manitype_dev@db:5432/manitype' }),
    ).toThrow(/ejemplo/);
    expect(loadConfig({ NODE_ENV: 'production', DB_DRIVER: 'pg', DATABASE_URL: 'postgres://manitype:Xk9-real-secret@db:5432/manitype' }).cookieSecure).toBe(true);
  });
});
