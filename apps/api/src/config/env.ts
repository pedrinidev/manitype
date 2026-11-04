import { existsSync } from 'node:fs';
import { z } from 'zod';

const bool = z
  .union([z.boolean(), z.enum(['true', 'false', '1', '0'])])
  .transform((v) => v === true || v === 'true' || v === '1');

const EnvSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
    HOST: z.string().default('127.0.0.1'),
    PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
    DB_DRIVER: z.enum(['pg', 'pglite']).default('pg'),
    DATABASE_URL: z.string().optional(),
    PGLITE_DATA_DIR: z.string().optional(),
    APP_ORIGINS: z.string().default('http://localhost:5173,http://localhost:3000'),
    // Quién puede mostrar ManiType dentro de un marco.
    //
    // Vacío = nadie, que es el valor por defecto y la postura segura: un
    // sitio con sesión iniciada dentro de un marco ajeno es la receta del
    // secuestro de clics. Se rellena solo para incrustarlo en un sitio
    // propio, y con la lista exacta de orígenes permitidos — nunca con '*'.
    FRAME_ANCESTORS: z.string().default(''),
    COOKIE_SECURE: bool.optional(),
    TRUST_PROXY: bool.default(false),
    SESSION_TTL_DAYS: z.coerce.number().int().min(1).max(365).default(30),
    PASSWORD_SCRYPT_COST: z.coerce.number().int().min(10).max(20).default(16),
    RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(300),
    AUTH_RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(10),
    LEADERBOARD_TTL_SECONDS: z.coerce.number().int().min(0).default(60),
    WEB_DIST_DIR: z.string().optional(),
    SEED_ADMIN_USERNAME: z.string().optional(),
    SEED_ADMIN_EMAIL: z.string().optional(),
    SEED_ADMIN_PASSWORD: z.string().optional(),
  })
  .refine((env) => env.DB_DRIVER !== 'pg' || Boolean(env.DATABASE_URL), {
    message: 'DATABASE_URL es obligatoria cuando DB_DRIVER=pg',
    path: ['DATABASE_URL'],
  });

export interface AppConfig {
  env: 'development' | 'production' | 'test';
  host: string;
  port: number;
  logLevel: string;
  db: { driver: 'pg' | 'pglite'; url?: string; dataDir?: string };
  origins: string[];
  /** Orígenes autorizados a enmarcar el sitio. Vacío = ninguno. */
  frameAncestors: string[];
  cookieSecure: boolean;
  trustProxy: boolean;
  sessionTtlDays: number;
  scryptCost: number;
  rateLimitMax: number;
  authRateLimitMax: number;
  leaderboardTtlSeconds: number;
  webDistDir?: string;
  seedAdmin?: { username: string; email: string; password: string };
}

/**
 * Valores de ejemplo públicos (están en `.env.example` y `docker-compose.yml`,
 * que se publican con el código). Nunca deben llegar a producción.
 */
export const EXAMPLE_SECRETS = ['cambia-esta-contraseña-larga', 'manitype_dev'];
export const MIN_ADMIN_PASSWORD_LENGTH = 12;

/**
 * Orígenes autorizados a mostrar la web dentro de un marco (`FRAME_ANCESTORS`).
 *
 * Esta lista abre una excepción a `frame-ancestors 'none'`, la defensa contra
 * el secuestro de clics. Un error aquí no rompe nada visible: deja la puerta
 * abierta en silencio. Por eso solo se aceptan ORÍGENES COMPLETOS y
 * explícitos. Un `*`, un `https:` a secas o un comodín de subdominio
 * autorizarían a cualquiera; una ruta, un espacio o un `;` delatan que el
 * valor no es lo que se cree — y un `;` llegaría a partir la cabecera CSP en
 * dos directivas.
 *
 * En producción, solo https: un origen http puede ser suplantado en la red.
 */
export function parseFrameAncestors(raw: string, production: boolean): string[] {
  const entries = raw
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);
  return entries.map((entry) => {
    const invalid = new Error(
      `Configuración inválida: FRAME_ANCESTORS «${entry}» no es un origen completo y explícito (p. ej. https://pedrinidev.com)`,
    );
    let url: URL;
    try {
      url = new URL(entry);
    } catch {
      throw invalid;
    }
    const isOrigin =
      (url.protocol === 'https:' || url.protocol === 'http:') &&
      /^[a-z0-9.-]+$/i.test(url.hostname) &&
      url.pathname === '/' &&
      !url.search &&
      !url.hash &&
      !url.username &&
      !url.password &&
      !/\s/.test(entry);
    if (!isOrigin) throw invalid;
    if (production && url.protocol !== 'https:') {
      throw new Error(`Configuración inválida: FRAME_ANCESTORS «${entry}»: en producción solo se admiten orígenes https`);
    }
    return url.origin;
  });
}

/** Carga `.env` si existe (sin sobrescribir variables ya definidas). */
export function loadDotEnv(path = '.env'): void {
  if (existsSync(path)) process.loadEnvFile(path);
}

export function loadConfig(source: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsed = EnvSchema.safeParse(source);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Configuración inválida: ${issues}`);
  }
  const env = parsed.data;
  if (env.SEED_ADMIN_PASSWORD && env.SEED_ADMIN_PASSWORD.length < MIN_ADMIN_PASSWORD_LENGTH) {
    throw new Error(`Configuración inválida: SEED_ADMIN_PASSWORD debe tener al menos ${MIN_ADMIN_PASSWORD_LENGTH} caracteres`);
  }
  if (env.NODE_ENV === 'production') {
    // Con el código publicado, una contraseña de ejemplo es una contraseña conocida.
    const leaked = EXAMPLE_SECRETS.find((example) => env.SEED_ADMIN_PASSWORD === example || env.DATABASE_URL?.includes(`:${example}@`));
    if (leaked) throw new Error('Configuración inválida: en producción no se pueden usar las contraseñas de ejemplo de .env.example');
  }
  const seedAdmin =
    env.SEED_ADMIN_USERNAME && env.SEED_ADMIN_EMAIL && env.SEED_ADMIN_PASSWORD
      ? { username: env.SEED_ADMIN_USERNAME, email: env.SEED_ADMIN_EMAIL, password: env.SEED_ADMIN_PASSWORD }
      : undefined;
  return {
    env: env.NODE_ENV,
    host: env.HOST,
    port: env.PORT,
    logLevel: env.LOG_LEVEL,
    db: { driver: env.DB_DRIVER, url: env.DATABASE_URL, dataDir: env.PGLITE_DATA_DIR },
    origins: env.APP_ORIGINS.split(',').map((o) => o.trim()).filter(Boolean),
    frameAncestors: parseFrameAncestors(env.FRAME_ANCESTORS, env.NODE_ENV === 'production'),
    cookieSecure: env.COOKIE_SECURE ?? env.NODE_ENV === 'production',
    trustProxy: env.TRUST_PROXY,
    sessionTtlDays: env.SESSION_TTL_DAYS,
    scryptCost: env.PASSWORD_SCRYPT_COST,
    rateLimitMax: env.RATE_LIMIT_MAX,
    authRateLimitMax: env.AUTH_RATE_LIMIT_MAX,
    leaderboardTtlSeconds: env.LEADERBOARD_TTL_SECONDS,
    webDistDir: env.WEB_DIST_DIR,
    seedAdmin,
  };
}
