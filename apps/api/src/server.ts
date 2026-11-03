import { buildApp } from './app.js';
import { loadConfig, loadDotEnv } from './config/env.js';
import { createDb } from './db/adapter.js';
import { migrate } from './db/migrate.js';
import { seed } from './db/seed/index.js';

loadDotEnv('../../.env');
loadDotEnv('.env');
const config = loadConfig();
const db = await createDb(config.db);

// PGlite (desarrollo sin Docker) arranca vacío: se migra y siembra automáticamente.
if (config.db.driver === 'pglite') {
  await migrate(db);
  await seed(db, config);
}

const { app, services } = await buildApp(config, db);

const cleanup = setInterval(() => {
  services.tests.cleanup().catch((err: unknown) => app.log.error({ err }, 'Limpieza de pruebas caducadas'));
}, 60 * 60 * 1000);
cleanup.unref();

const shutdown = async (signal: string) => {
  app.log.info(`Recibido ${signal}, cerrando…`);
  clearInterval(cleanup);
  await app.close();
  await db.close();
  process.exit(0);
};
process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));

await app.listen({ host: config.host, port: config.port });
