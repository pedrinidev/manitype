# Instalación, ejecución y despliegue

## Requisitos
- Node.js ≥ 22 (probado con 24) y npm ≥ 10.
- Docker (para PostgreSQL) **o** ninguno (modo PGlite).
- Google Chrome (solo para las pruebas E2E).

## Ejecución local con PostgreSQL (recomendado)
```bash
npm install
cp .env.example .env          # ajusta SEED_ADMIN_* y contraseñas
npm run db:up                 # PostgreSQL 18 en Docker (127.0.0.1:5432)
npm run db:seed               # migraciones + datos iniciales + superadmin
npm run dev                   # API :3000 + web :5173 (proxy /api y /ws)
```
Abrir http://localhost:5173.

## Ejecución local sin Docker (PGlite)
En `.env`: `DB_DRIVER=pglite` y, para conservar datos, `PGLITE_DATA_DIR=./.data/pglite`. Con PGlite la API migra y siembra automáticamente al arrancar. `npm run dev`.

## Scripts
| Script | Acción |
|---|---|
| `npm run dev` | API (tsx watch) + web (Vite). |
| `npm run build` | Compila core, API y web. |
| `npm start` | Arranca la API compilada (`apps/api/dist`). |
| `npm run typecheck` | Comprobación de tipos de todo el monorepo. |
| `npm test` | Pruebas unitarias y de integración (Vitest). |
| `npm run test:e2e` | Pruebas de interfaz (Playwright, instancia aislada). |
| `npm run db:migrate` / `db:seed` | Migraciones / datos iniciales (idempotentes). |

## Producción con Docker Compose
```bash
cp .env.example .env   # valores reales: POSTGRES_PASSWORD, SEED_ADMIN_*, APP_ORIGINS=https://tu-dominio
docker compose --profile prod up -d --build
```
La imagen (`Dockerfile`, multi‑etapa) compila todo, aplica migraciones y seed al arrancar y sirve la web compilada desde la propia API (`WEB_DIST_DIR`), así que solo se expone el puerto 3000.

Recomendaciones:
- Poner delante un proxy con TLS (Caddy, nginx, Traefik) y configurar `TRUST_PROXY=true`, `COOKIE_SECURE=true`, `APP_ORIGINS=https://tu-dominio`.
- El proxy debe permitir WebSocket en `/ws/`.
- Copias de seguridad de PostgreSQL (`pg_dump`) programadas.
- `PASSWORD_SCRYPT_COST=16` (por defecto).
- El servidor no arranca en producción con las contraseñas de ejemplo de `.env.example` (superadministrador o base de datos) ni con una contraseña de superadministrador de menos de 12 caracteres, y `docker compose` exige `POSTGRES_PASSWORD`.
- `GET /api/health` comprueba la base de datos (503 si no responde); lo usa el `HEALTHCHECK` de la imagen.

## Publicar el código (GitHub)
El repositorio no incluye ningún secreto: `.env`, los datos locales (`.data/`), las compilaciones, los resultados de pruebas, las claves y certificados están en `.gitignore`. Antes de subirlo:

```bash
npm run check:secrets
```

Comprueba que ningún valor secreto de tu `.env` aparece en los archivos del proyecto, que `.env` está ignorado y que no hay claves privadas (nunca imprime los valores). Si alguna vez se publicó un secreto real por error, cámbialo (rotarlo) aunque lo borres después: el historial de git lo conserva.

Valores que son públicos a propósito y no deben usarse en producción: los de `.env.example` y la cuenta de pruebas E2E de `apps/web/playwright.config.ts` (solo existe en la base de datos en memoria de las pruebas).

## Escalado
- La API es sin estado salvo las salas de carreras (`RaceManager` en memoria). Para varias instancias: afinidad de sesión para `/ws/` o sustituir el almacén de salas por Redis pub/sub.
- Rankings: instantáneas en la tabla `leaderboards` con TTL (`LEADERBOARD_TTL_SECONDS`) e índice parcial sobre resultados clasificatorios.
- Limpieza periódica de sesiones de prueba caducadas (cada hora).

## Variables de entorno
Ver `.env.example` (todas validadas al arrancar en `apps/api/src/config/env.ts`; la API no arranca con configuración inválida).
