/** CLI de base de datos: `migrate` | `seed`. */
import { loadConfig, loadDotEnv } from '../config/env.js';
import { createDb } from './adapter.js';
import { migrate } from './migrate.js';
import { seed } from './seed/index.js';

loadDotEnv('../../.env');
loadDotEnv('.env');
const command = process.argv[2];
const config = loadConfig();
const db = await createDb(config.db);

try {
  if (command === 'migrate') {
    const applied = await migrate(db);
    console.log(applied.length ? `Migraciones aplicadas: ${applied.join(', ')}` : 'Base de datos al día.');
  } else if (command === 'seed') {
    await migrate(db);
    console.log('Datos iniciales:', await seed(db, config));
  } else {
    console.error('Uso: cli.ts <migrate|seed>');
    process.exitCode = 1;
  }
} finally {
  await db.close();
}
