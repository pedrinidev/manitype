# ManiType

Plataforma gratuita para **aprender, practicar y competir en mecanografía**: academia progresiva, speed test con métricas verificadas, zona de práctica, entrenamiento inteligente, videojuegos, rankings, desafíos, carreras multijugador en tiempo real, estadísticas, logros y certificados verificables. Interfaz en español e inglés.

## Inicio rápido

```bash
npm install
cp .env.example .env      # ajusta SEED_ADMIN_* (superadministrador inicial)
npm run db:up             # PostgreSQL 18 en Docker
npm run db:seed           # migraciones + contenido inicial + superadmin
npm run dev               # http://localhost:5173
```

¿Sin Docker? Pon `DB_DRIVER=pglite` en `.env` (PostgreSQL embebido; añade `PGLITE_DATA_DIR=./.data/pglite` para conservar datos) y ejecuta `npm run dev`.

## Estructura

```
packages/core   Motor de escritura, métricas, textos, teclados, gamificación, recomendaciones y antitrampas (TS puro, compartido)
apps/api        API REST + WebSocket (Node.js, Fastify, PostgreSQL)
apps/web        Frontend (TypeScript, HTML, CSS, Vite; sin framework pesado)
docs/           Documentación técnica
```

## Scripts

| Comando | Descripción |
|---|---|
| `npm run dev` | API (:3000) + web (:5173) en modo desarrollo |
| `npm test` | Pruebas unitarias e integración (Vitest) |
| `npm run test:e2e` | Pruebas de interfaz (Playwright + Chrome, instancia aislada) |
| `npm run typecheck` | Comprobación de tipos |
| `npm run build` / `npm start` | Compilación y arranque de producción |
| `docker compose --profile prod up -d --build` | Despliegue completo con Docker |
| `npm run check:secrets` | Comprueba que no hay secretos en el código antes de publicarlo (p. ej. en GitHub) |

## Documentación

| Documento | Contenido |
|---|---|
| [docs/plan.md](docs/plan.md) | Análisis del alcance, decisiones, fases y riesgos |
| [docs/benchmarking.md](docs/benchmarking.md) | Estudio de plataformas de referencia |
| [docs/architecture.md](docs/architecture.md) | Arquitectura, ADR y diagrama |
| [docs/database.md](docs/database.md) | Modelo de datos y diagrama entidad‑relación |
| [docs/metrics.md](docs/metrics.md) | Fórmulas de WPM, CPM, precisión, consistencia y antitrampas |
| [docs/modules.md](docs/modules.md) | Módulos, reglas de progresión y cómo extender |
| [docs/api.md](docs/api.md) | Referencia de la API REST y del WebSocket |
| [docs/security.md](docs/security.md) | Seguridad, permisos e integridad de resultados |
| [docs/mobile_flow.md](docs/mobile_flow.md) | Uso en móviles y arquitectura MVVM futura |
| [docs/testing.md](docs/testing.md) | Pruebas y resultados |
| [docs/deployment.md](docs/deployment.md) | Instalación, ejecución y despliegue |
| [docs/roadmap.md](docs/roadmap.md) | Funcionalidades terminadas y pendientes |
| [docs/qa.md](docs/qa.md) | Revisión de QA: método, hallazgos y correcciones |

## Publicar en GitHub
`.env` (con tus contraseñas reales) y los datos locales nunca se suben: están en `.gitignore`. Antes de publicar, ejecuta `npm run check:secrets`. Más detalles en [docs/deployment.md](docs/deployment.md#publicar-el-código-github).

## Licencia del contenido
Todo el contenido (textos, lecciones, listas de palabras, iconos y diseño) es original del proyecto ManiType. Los certificados acreditan resultados obtenidos en la plataforma y no son acreditaciones oficiales ni académicas.
