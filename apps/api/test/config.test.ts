import { describe, expect, it } from 'vitest';
import { loadConfig, parseFrameAncestors } from '../src/config/env.js';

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

describe('FRAME_ANCESTORS', () => {
  it('sin valor no autoriza a nadie', () => {
    expect(loadConfig(base).frameAncestors).toEqual([]);
  });

  it('acepta orígenes completos y los normaliza', () => {
    expect(parseFrameAncestors('https://pedrinidev.com/, https://Otro.Example.com:8443', true)).toEqual([
      'https://pedrinidev.com',
      'https://otro.example.com:8443',
    ]);
  });

  // Cada uno de estos abriría el marco a más de lo que parece, o partiría la
  // cabecera CSP. Ninguno puede pasar en silencio.
  it.each([
    ['*'],
    ['https:'],
    ["'self'"],
    ['https://*.pedrinidev.com'],
    ['https://pedrinidev.com/juegos'],
    ['https://pedrinidev.com;script-src *'],
    ['https://pedrinidev.com?x=1'],
    ['https://usuario:clave@pedrinidev.com'],
    ['ftp://pedrinidev.com'],
    ['pedrinidev.com'],
  ])('rechaza «%s»', (valor) => {
    expect(() => parseFrameAncestors(valor, false)).toThrow(/FRAME_ANCESTORS/);
  });

  it('en producción exige https', () => {
    expect(() => parseFrameAncestors('http://localhost:4321', true)).toThrow(/https/);
    expect(parseFrameAncestors('http://localhost:4321', false)).toEqual(['http://localhost:4321']);
  });
});
