# Arquitectura de ManiType

## 1. Vista general

```mermaid
flowchart LR
  subgraph Browser["Navegador (apps/web · Vite + TypeScript)"]
    UI["Páginas / componentes"] --> Store["Store de estado"]
    UI --> Engine["@manitype/core\nmotor + métricas + textos"]
    Store --> ApiClient["Cliente API centralizado\n(fetch + CSRF)"]
    UI --> WSClient["Cliente WebSocket\n(carreras)"]
    Store --> Local["localStorage\n(invitados y ajustes)"]
  end

  subgraph Server["Servidor (apps/api · Node.js + Fastify)"]
    Routes["Rutas REST /api/v1\n(controladores sin lógica)"] --> Services["Servicios\n(reglas de negocio)"]
    Services --> Repos["Repositorios\n(SQL parametrizado)"]
    Services --> CoreS["@manitype/core\nreplay + antitrampas + logros"]
    WS["WebSocket /ws/races\nGestor de salas"] --> Services
    Plugins["Plugins: sesión, CSRF,\nrate limit, cabeceras, errores"] --> Routes
  end

  Repos --> DB[("PostgreSQL 16\n(PGlite en pruebas)")]
  ApiClient -- "HTTPS JSON" --> Plugins
  WSClient -- "WSS" --> WS
```

## 2. Decisiones arquitectónicas (ADR)

### ADR‑001 · Monorepo con npm workspaces
- **Decisión:** `packages/core`, `apps/api`, `apps/web` en un solo repositorio con workspaces de npm.
- **Motivo:** la lógica de métricas debe ser idéntica en navegador y servidor (el servidor recalcula los resultados). Un paquete compartido elimina duplicación.
- **Alternativas descartadas:** pnpm/turborepo (no instalados; npm basta).

### ADR‑002 · Frontend sin framework pesado
- **Decisión:** TypeScript + HTML5 + CSS3 con Vite. Micro‑núcleo propio: `h()` para crear DOM seguro, router con History API y carga diferida de páginas, store observable, i18n tipado.
- **Motivo:** requisito explícito (§7 "no incorporar frameworks pesados") y rendimiento del motor de escritura: cada pulsación modifica solo el `<span>` afectado, sin diff de VDOM.
- **Consecuencia:** se documenta el patrón de componentes (`modules.md`) para mantener la coherencia.

### ADR‑003 · Backend Fastify
- **Decisión:** Fastify 5 con plugins oficiales (`cookie`, `helmet`, `rate-limit`, `websocket`, `static`).
- **Motivo:** rendimiento, validación y plugins oficiales mantenidos; menos código de seguridad propio.
- **Capas:** `routes.ts` (HTTP: parsea, valida con zod, llama al servicio, responde) → `service.ts` (reglas) → `repository.ts` (SQL) → `db/adapter.ts`.

### ADR‑004 · PostgreSQL con adaptador doble (pg / PGlite)
- **Decisión:** interfaz `Db { query, transaction }` con dos implementaciones: `pg` (producción, Docker) y `@electric-sql/pglite` (pruebas y desarrollo sin Docker).
- **Motivo:** pruebas de integración reales contra PostgreSQL sin servicios externos; mismo SQL.
- **Migraciones:** archivos `.sql` numerados y un migrador propio (≈60 líneas), tabla `schema_migrations`. Sin ORM: SQL explícito y parametrizado (`$1…`), lo que impide la inyección SQL.

### ADR‑005 · Sesiones opacas en cookie en lugar de JWT
- **Decisión:** token aleatorio de 256 bits en cookie `HttpOnly; SameSite=Lax; Secure` (en producción). En BD solo se guarda su SHA‑256.
- **Motivo:** revocación inmediata (logout, suspensión), sin exponer tokens a JavaScript (XSS). CSRF mitigado con `SameSite` + token *double‑submit* en cabecera `X-CSRF-Token` + comprobación de `Origin`.
- **Contraseñas:** `scrypt` nativo de Node (N=2^16, r=8, p=1, sal de 16 bytes), parámetros guardados en el hash para poder subirlos.

### ADR‑006 · Resultados verificados por replay
- **Decisión:** los usuarios registrados piden una sesión de prueba (`POST /tests`); el servidor genera y guarda el texto. Al terminar se envía el **registro de pulsaciones** y el servidor lo reproduce con `@manitype/core` para calcular las métricas. Las métricas del cliente se ignoran.
- **Controles:** uso único, caducidad, tiempo de servidor ≥ duración, límites de WPM, regularidad sospechosa de intervalos, registro de eventos de seguridad.

### ADR‑007 · Tiempo real con WebSocket
- **Decisión:** `@fastify/websocket` y un `RaceManager` en memoria detrás de una interfaz.
- **Escalado:** para varias instancias, sustituir el almacenamiento de salas por Redis pub/sub (documentado; no necesario en una instancia).

### ADR‑008 · Contenido original y en base de datos
- Listas de palabras comunes y textos escritos para el proyecto. Textos, cursos, lecciones, ejercicios, logros y juegos se guardan en BD y se administran desde el panel.

### ADR‑009 · Dependencias justificadas
| Paquete | Dónde | Justificación |
|---|---|---|
| fastify + @fastify/* oficiales | api | Servidor HTTP/WS y seguridad estándar |
| pg | api | Driver PostgreSQL |
| @electric-sql/pglite | api | PostgreSQL embebido para pruebas/dev |
| zod | api | Validación declarativa de entradas |
| vite | web (dev) | Compilación/empaquetado TS→JS |
| @fontsource-variable/* | web | Tipografías autoalojadas (sin terceros en tiempo de ejecución) |
| typescript, vitest, tsx, happy-dom, @playwright/test | dev | Compilación y pruebas |

No se usan bibliotecas de gráficos (gráficos SVG propios), ni ORMs, ni frameworks de UI.

### ADR‑010 · Competición abierta a invitados (2026‑11‑02)
- **Contexto:** competir no debe exigir cuenta. El usuario eligió que los invitados **participen sin entrar en rankings**.
- **Decisión:**
  - *Carreras*: identidad de invitado con un token aleatorio en la cookie `HttpOnly` `mt_guest` (sin estado en el servidor; la clave del participante es el hash del token) y un apodo validado igual en cliente y servidor (`normalizeGuestName` del núcleo). La llegada del invitado pasa por el mismo `replay` + `validateResult` que la de un usuario, pero en memoria: no se guarda en la base de datos, no da XP ni logros. Los usuarios registrados de la misma carrera conservan su puesto real.
  - *Desafíos*: `GET /challenges/:id` incluye el texto; el invitado lo escribe en su navegador y su mejor marca se guarda en `localStorage`. Solo las sesiones emitidas por el servidor (usuarios) entran en la clasificación y dan XP.
- **Consecuencias:** sin spam ni suplantación en los rankings. Para frenar el abuso sin cuenta: una sala en espera por identidad, como máximo 10 salas en espera por IP y límites de peticiones por ruta.

## 3. Flujo de una prueba verificada

```mermaid
sequenceDiagram
  participant U as Usuario
  participant W as Web
  participant A as API
  participant C as core (servidor)
  participant D as PostgreSQL
  W->>A: POST /api/v1/tests {mode, language, duration}
  A->>C: generateText(seed, config)
  A->>D: INSERT typing_tests (texto, seed, issued_at)
  A-->>W: {testId, text}
  U->>W: escribe (beforeinput)
  W->>W: motor local (resaltado, WPM en vivo)
  W->>A: POST /api/v1/tests/{id}/result {keystrokes}
  A->>C: replay(text, keystrokes) → métricas
  A->>C: validateResult(...) → valid/flagged/rejected
  A->>D: INSERT result, UPSERT stats, récords, XP, logros (transacción)
  A-->>W: resultado oficial + logros nuevos
```

Los invitados ejecutan el mismo motor en local y guardan el resultado en `localStorage`. En las carreras multijugador, en cambio, su llegada la valida el servidor (ADR‑010).

## 4. Seguridad (resumen)
Detalle en `security.md`. Cabeceras CSP/HSTS (helmet), rate limit global y estricto en auth, validación zod en toda entrada, SQL parametrizado, renderizado con `textContent` (nunca `innerHTML` con datos de usuario), roles verificados en servidor, auditoría de acciones administrativas.

## 5. Estructura de carpetas
Ver `plan.md §5` y `modules.md`.
