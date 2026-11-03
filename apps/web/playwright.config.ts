/**
 * Pruebas de interfaz de los flujos críticos. Levantan una instancia aislada
 * (API con PostgreSQL embebido en memoria + Vite) para no tocar datos reales.
 */
import { defineConfig } from '@playwright/test';

export const E2E_ADMIN = { username: 'e2e_admin', email: 'e2e_admin@manitype.test', password: 'E2E-admin-pass-123' };
const API_PORT = 3100;
const WEB_PORT = 5174;

export default defineConfig({
  testDir: './e2e',
  testMatch: /.*\.spec\.ts/,
  timeout: 120_000,
  expect: { timeout: 10_000 },
  workers: 1,
  fullyParallel: false,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${WEB_PORT}`,
    channel: 'chrome',
    locale: 'es-ES',
    colorScheme: 'dark',
    trace: 'retain-on-failure',
  },
  webServer: [
    {
      command: 'npx tsx --conditions=development src/server.ts',
      cwd: '../api',
      port: API_PORT,
      reuseExistingServer: false,
      timeout: 60_000,
      env: {
        NODE_ENV: 'development',
        LOG_LEVEL: 'warn',
        PORT: String(API_PORT),
        DB_DRIVER: 'pglite',
        PGLITE_DATA_DIR: '',
        APP_ORIGINS: `http://localhost:${WEB_PORT}`,
        PASSWORD_SCRYPT_COST: '12',
        AUTH_RATE_LIMIT_MAX: '1000',
        RATE_LIMIT_MAX: '10000',
        LEADERBOARD_TTL_SECONDS: '0',
        SEED_ADMIN_USERNAME: E2E_ADMIN.username,
        SEED_ADMIN_EMAIL: E2E_ADMIN.email,
        SEED_ADMIN_PASSWORD: E2E_ADMIN.password,
      },
    },
    {
      command: `npx vite --port ${WEB_PORT} --strictPort`,
      port: WEB_PORT,
      reuseExistingServer: false,
      env: { MANITYPE_API_URL: `http://127.0.0.1:${API_PORT}` },
    },
  ],
});
