// Comprobación antes de publicar el código (p. ej. en GitHub): falla si algún
// secreto real de `.env` aparece en un archivo del proyecto, si `.env` no está
// ignorado por git o si hay claves privadas. Nunca imprime los valores.
// Uso: npm run check:secrets
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const IGNORED_DIRS = new Set(['node_modules', '.git', 'dist', 'test-results', 'playwright-report', '.data', 'coverage', '.cache']);
const BINARY = /\.(png|jpe?g|gif|ico|woff2?|ttf|zip|tsbuildinfo)$/i;
const SECRET_KEYS = /(PASSWORD|SECRET|TOKEN|API_KEY|PRIVATE|DATABASE_URL)/;
const PRIVATE_KEY = /-----BEGIN [A-Z ]*PRIVATE KEY-----/;
const problems = [];

const parseEnv = (path) =>
  existsSync(path)
    ? Object.fromEntries(
        readFileSync(path, 'utf8')
          .split('\n')
          .filter((line) => line.includes('=') && !line.trimStart().startsWith('#'))
          .map((line) => [line.slice(0, line.indexOf('=')).trim(), line.slice(line.indexOf('=') + 1).trim()]),
      )
    : {};

// Valores de .env que son secretos reales (los de .env.example son públicos a propósito).
const example = parseEnv(join(root, '.env.example'));
const exampleValues = new Set(Object.values(example));
const secrets = Object.entries(parseEnv(join(root, '.env')))
  .filter(([key, value]) => SECRET_KEYS.test(key) && value.length >= 8 && !exampleValues.has(value))
  .map(([key, value]) => ({ key, value }));

const gitignore = existsSync(join(root, '.gitignore')) ? readFileSync(join(root, '.gitignore'), 'utf8').split('\n').map((l) => l.trim()) : [];
if (!gitignore.includes('.env')) problems.push('.gitignore no excluye .env');

function walk(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    const rel = relative(root, path);
    if (statSync(path).isDirectory()) {
      if (!IGNORED_DIRS.has(name)) walk(path);
      continue;
    }
    if (name === '.env' || (name.startsWith('.env.') && name !== '.env.example') || BINARY.test(name)) continue;
    const text = readFileSync(path, 'utf8');
    for (const { key } of secrets.filter((s) => text.includes(s.value))) problems.push(`${rel} contiene el valor de ${key}`);
    if (PRIVATE_KEY.test(text)) problems.push(`${rel} contiene una clave privada`);
  }
}
walk(root);

if (problems.length) {
  console.error(`✗ Datos sensibles que no deben publicarse:\n  - ${problems.join('\n  - ')}`);
  process.exit(1);
}
console.log(`✓ Sin secretos en el código (${secrets.length} secretos de .env comprobados; .env está ignorado por git).`);
