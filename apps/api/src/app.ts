/**
 * Composición de la aplicación: plugins de seguridad, servicios y rutas.
 * Se usa igual en producción, desarrollo y pruebas de integración.
 */
import cookie from '@fastify/cookie';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import websocket from '@fastify/websocket';
import Fastify, { type FastifyInstance } from 'fastify';
import type { AppConfig } from './config/env.js';
import type { Db } from './db/adapter.js';
import { AcademyService } from './modules/academy/service.js';
import { registerAcademyRoutes } from './modules/academy/routes.js';
import { registerAdminRoutes } from './modules/admin/routes.js';
import { AdminService } from './modules/admin/service.js';
import { registerAuthRoutes } from './modules/auth/routes.js';
import { AuthService } from './modules/auth/service.js';
import { registerCertificateRoutes } from './modules/certificates/routes.js';
import { CertificatesService } from './modules/certificates/service.js';
import { ChallengesService } from './modules/challenges/service.js';
import { registerGameRoutes } from './modules/games/routes.js';
import { GamesService } from './modules/games/service.js';
import { registerGamificationRoutes } from './modules/gamification/routes.js';
import { GamificationService } from './modules/gamification/service.js';
import { registerCompetitionRoutes } from './modules/leaderboards/routes.js';
import { LeaderboardsService } from './modules/leaderboards/service.js';
import { PlatformService } from './modules/platform/service.js';
import { RaceManager, type RaceManagerOptions } from './modules/races/manager.js';
import { registerRaceRoutes } from './modules/races/routes.js';
import { registerStatsRoutes } from './modules/stats/routes.js';
import { StatsService } from './modules/stats/service.js';
import { registerTestRoutes } from './modules/tests/routes.js';
import { TestsService } from './modules/tests/service.js';
import { registerTextRoutes } from './modules/texts/routes.js';
import { registerUserRoutes } from './modules/users/routes.js';
import { UsersService } from './modules/users/service.js';
import { registerCsrf } from './plugins/csrf.js';
import { registerErrorHandler, registerJsonNotFound } from './plugins/errors.js';
import { registerSession } from './plugins/session.js';
import { registerStatic } from './plugins/static.js';

export interface Services {
  platform: PlatformService;
  gamification: GamificationService;
  auth: AuthService;
  users: UsersService;
  academy: AcademyService;
  challenges: ChallengesService;
  tests: TestsService;
  stats: StatsService;
  leaderboards: LeaderboardsService;
  games: GamesService;
  certificates: CertificatesService;
  races: RaceManager;
  admin: AdminService;
}

export interface BuildOptions {
  races?: RaceManagerOptions;
}

export async function buildApp(config: AppConfig, db: Db, options: BuildOptions = {}): Promise<{ app: FastifyInstance; services: Services }> {
  const app = Fastify({
    logger:
      config.env === 'test'
        ? false
        : {
            level: config.logLevel,
            // Sin la query string: puede llevar datos personales (p. ej. el apodo de un invitado).
            serializers: {
              req: (request: { method: string; url: string; hostname?: string; ip?: string }) => ({
                method: request.method,
                url: request.url.split('?')[0],
                host: request.hostname,
                remoteAddress: request.ip,
              }),
            },
          },
    trustProxy: config.trustProxy,
    bodyLimit: 256 * 1024,
  });

  await app.register(cookie);
  await app.register(helmet, {
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:'],
        fontSrc: ["'self'", 'data:'],
        connectSrc: ["'self'", 'ws:', 'wss:'],
        objectSrc: ["'none'"],
        // Por defecto, nadie puede enmarcarlo. Si FRAME_ANCESTORS trae
        // orígenes, se permiten SOLO esos (y el propio sitio).
        frameAncestors:
          config.frameAncestors.length > 0
            ? ["'self'", ...config.frameAncestors]
            : ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
        // Solo con HTTPS: en HTTP (p. ej. red local) rompería la carga de recursos.
        upgradeInsecureRequests: config.cookieSecure ? [] : null,
      },
    },
    crossOriginEmbedderPolicy: false,
    // X-Frame-Options no sabe decir «permite este otro origen»: solo
    // DENY o SAMEORIGIN. Con un marco externo autorizado, dejarla puesta
    // contradiría a la CSP, así que se retira y manda `frame-ancestors`,
    // que es la cabecera moderna y la que sí distingue orígenes.
    frameguard: config.frameAncestors.length > 0 ? false : undefined,
  });
  await app.register(rateLimit, { global: true, max: config.rateLimitMax, timeWindow: '1 minute' });
  await app.register(websocket, { options: { maxPayload: 1024 * 1024 } });

  registerErrorHandler(app);
  registerCsrf(app, { origins: config.origins, cookieSecure: config.cookieSecure });
  registerSession(app, { db, ttlDays: config.sessionTtlDays, cookieSecure: config.cookieSecure });

  const platform = new PlatformService(db);
  const gamification = new GamificationService(db);
  const academy = new AcademyService(db);
  const challenges = new ChallengesService(db);
  const tests = new TestsService(db, gamification, academy, challenges);
  const services: Services = {
    platform,
    gamification,
    auth: new AuthService(db, config, gamification, platform),
    users: new UsersService(db, gamification),
    academy,
    challenges,
    tests,
    stats: new StatsService(db),
    leaderboards: new LeaderboardsService(db, config.leaderboardTtlSeconds),
    games: new GamesService(db, gamification),
    certificates: new CertificatesService(db),
    races: new RaceManager(db, tests, app.log, options.races),
    admin: new AdminService(db, platform),
  };

  // Comprueba de verdad la base de datos: el HEALTHCHECK de Docker depende de esta respuesta.
  app.get('/api/health', async (_request, reply) => {
    try {
      await Promise.race([db.query('SELECT 1'), new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 2000))]);
      return { status: 'ok', db: db.driver };
    } catch {
      return reply.status(503).send({ status: 'error', db: db.driver });
    }
  });
  registerAuthRoutes(app, services.auth, config);
  registerUserRoutes(app, services.users, services.auth);
  registerTextRoutes(app, db);
  registerTestRoutes(app, services.tests);
  registerStatsRoutes(app, services.stats, platform);
  registerAcademyRoutes(app, academy);
  registerGamificationRoutes(app, gamification);
  registerCompetitionRoutes(app, services.leaderboards, challenges);
  registerGameRoutes(app, services.games);
  registerCertificateRoutes(app, services.certificates);
  registerRaceRoutes(app, services.races, platform, db, { origins: config.origins, cookieSecure: config.cookieSecure });
  registerAdminRoutes(app, services.admin);

  if (config.webDistDir) registerStatic(app, config.webDistDir);
  else registerJsonNotFound(app);

  app.addHook('onClose', async () => services.races.shutdown());
  return { app, services };
}
