# ManiType — Plan técnico de desarrollo

> Documento de la Fase 1 (Investigación y planificación). Fuente de requisitos: `writing-block.md`.
> Reglas de trabajo: `../CLAUDE.md` (arquitectura antes de código, backend primero, documentación continua).

## 1. Análisis del alcance

ManiType es una plataforma web full stack con estos módulos funcionales:

| # | Módulo | Público | Persistencia |
|---|--------|---------|--------------|
| 1 | Academia (cursos → lecciones → ejercicios, 5 niveles) | Invitado y registrado | `localStorage` / PostgreSQL |
| 2 | Motor de pruebas (tiempo/palabras, 7 modos, métricas) | Invitado y registrado | `localStorage` / PostgreSQL |
| 3 | Zona de práctica (letras, palabras, números, símbolos, combinaciones, puntos débiles) | Ambos | ídem |
| 4 | Entrenamiento inteligente (análisis determinista + recomendaciones explicables) | Ambos (local o nube) | estadísticas por tecla/bigrama/palabra |
| 5 | Videojuegos (Typing Rally —sustituye a Typing Invaders—, Cometas de Palabras —sustituye a Word Challenge—, Heladería de Palabras —sustituye a Typing Survival—; registro modular; cambios del 2026‑11‑02 a petición del usuario) | Ambos | récords locales / nube |
| 6 | Competición (rankings, récords, desafíos diarios/semanales/mensuales, carreras en tiempo real) | Ambos: los invitados participan en desafíos y carreras sin entrar en rankings (ADR‑010) | PostgreSQL + WebSocket |
| 7 | Estadísticas (resumen, evolución día/semana/mes/histórico, filtros) | Ambos (nube solo registrados) | PostgreSQL |
| 8 | Gamificación (XP, niveles, insignias, rachas, récords, recompensas: temas desbloqueables) | Registrados | PostgreSQL |
| 9 | Perfiles (público/privado, avatar, país, logros) | Registrados | PostgreSQL |
| 10 | Certificados (requisitos, código verificable, página pública de verificación) | Registrados | PostgreSQL |
| 11 | Administración (roles superadmin/admin/editor, CRUD de contenido, reportes, auditoría) | Staff | PostgreSQL |
| 12 | i18n (interfaz ES/EN, idioma de ejercicio separado, distribuciones ES/EN QWERTY) | Todos | ajustes |

## 2. Requisitos ambiguos y decisión tomada

| Ambigüedad | Decisión | Motivo |
|---|---|---|
| ¿Cómo se cuenta un "error"? | Cada pulsación de carácter distinta del carácter esperado en ese momento cuenta como error, aunque luego se corrija. Además se informan los errores **no corregidos** (que quedan en el texto final). | Medida honesta y estable; ver `metrics.md`. |
| WPM neto vs. bruto | Bruto = todas las pulsaciones de carácter / 5 / minutos. Neto = caracteres correctos del texto final / 5 / minutos. | Evita que borrar y reescribir infle el neto. |
| Consistencia | `100 × (1 − CV)` del WPM bruto por segundo, acotado a [0, 100]. | Fórmula propia, documentada y estable. |
| ¿Modelo de entrada por palabra o por carácter? | Flujo de caracteres (cada posición del texto se compara con la entrada), con modo opcional "bloquear en error" para la academia. | Simple, explicable, idéntico en cliente y servidor (replay). |
| Pausa | Disponible en academia y práctica. Deshabilitada en pruebas clasificatorias y desafíos. | Integridad de los rankings. |
| "Ranking mundial" vs. "diferenciar idiomas" | Todo ranking se filtra por idioma del ejercicio (el "mundial" agrupa a todos los países para un idioma). | Comparaciones justas (sección 5 del requisito). |
| "Ranking por puntuación" | Puntuación de prueba = `round(WPM neto × (precisión/100)²)`; el ranking suma las puntuaciones del periodo. | Premia velocidad, precisión y constancia. |
| Recompensas virtuales | Temas visuales desbloqueables por nivel/logros. | Funcionales, sin moneda ficticia. |
| Datos de invitados al registrarse | No se importan a la nube: no son verificables (sin sesión emitida por el servidor). | Evita estadísticas no verificadas. Queda como mejora pendiente opcional. |
| Validación de juegos | Validación por plausibilidad (límites de puntuación por segundo, WPM máximo). Los juegos no participan en rankings de pruebas. | Un replay completo de juegos requiere un motor determinista en servidor; fase futura. |
| Avatares | Avatares predefinidos generados (SVG/inicial + color). Sin subida de imágenes. | Evita riesgos de almacenamiento/moderación de imágenes. |
| App móvil nativa | No forma parte del requisito. La web es responsive y táctil; `mobile_flow.md` documenta el flujo móvil y cómo una app MVVM futura consumiría la API. | Requisito pide web; CLAUDE.md exige el documento. |

## 3. Investigación

Ver `benchmarking.md` (incluye qué se pudo verificar y qué no).

## 4. Arquitectura propuesta

Ver `architecture.md`. Resumen:

- **Monorepo npm workspaces** con tres paquetes:
  - `packages/core` — TypeScript puro sin dependencias: motor de escritura, métricas, generador de textos, distribuciones de teclado, gamificación, recomendaciones y antitrampas. **Se ejecuta igual en navegador y servidor**, lo que permite que el servidor recalcule los resultados a partir del registro de pulsaciones.
  - `apps/api` — Node.js + TypeScript + Fastify. Capas: rutas (controladores) → servicios → repositorios → adaptador de BD. WebSocket para carreras.
  - `apps/web` — TypeScript + HTML5 + CSS3 con Vite, sin framework pesado: micro‑núcleo propio (router, store, componentes, i18n, cliente API).
- **PostgreSQL 16** (Docker Compose). Para pruebas automáticas y arranque sin Docker se usa **PGlite** (PostgreSQL real compilado a WASM) detrás del mismo adaptador.

## 5. Estructura de carpetas

```
ManiType/
├── apps/
│   ├── api/                 # Backend Fastify (REST + WebSocket)
│   │   ├── migrations/      # SQL versionado
│   │   ├── src/
│   │   │   ├── config/      # Variables de entorno validadas
│   │   │   ├── db/          # Adaptador pg/PGlite, migrador, seeds
│   │   │   ├── plugins/     # auth, csrf, errores, seguridad
│   │   │   ├── modules/     # <módulo>/{routes,service,repository,schemas}.ts
│   │   │   └── ws/          # Carreras multijugador
│   │   └── test/            # Integración (Fastify inject + PGlite)
│   └── web/                 # Frontend Vite
│       ├── src/
│       │   ├── app/         # router, store, layout, navegación
│       │   ├── lib/         # dom, api, i18n, storage
│       │   ├── components/  # TypingBox, Keyboard, Chart, Modal…
│       │   ├── features/    # home, test, practice, learn, games, compete…
│       │   ├── i18n/        # es.ts, en.ts
│       │   └── styles/      # tokens, temas, base, componentes
│       ├── test/            # Unitarias (happy-dom)
│       └── e2e/             # Playwright (flujos críticos)
├── packages/core/           # Lógica compartida y pura
├── docs/                    # Documentación del sistema
├── docker-compose.yml
├── Dockerfile
└── .env.example
```

## 6. Fases de implementación

Respetando `writing-block.md §14` y la regla de `CLAUDE.md` "backend primero":

1. **Fase 1 — Planificación** (este documento, benchmarking, arquitectura, modelo de datos).
2. **Fase 2 — Núcleo compartido** (`packages/core`): motor, métricas, textos, teclados, gamificación, recomendaciones, antitrampas + pruebas unitarias.
3. **Fase 3 — Backend**: configuración, BD, migraciones, seeds, seguridad, autenticación, módulos REST, WebSocket + pruebas de integración.
4. **Fase 4 — Frontend base**: identidad visual, temas, navegación, componentes reutilizables, página principal.
5. **Fase 5 — Speed Test y Práctica** con estadísticas locales.
6. **Fase 6 — Academia**.
7. **Fase 7 — Videojuegos**.
8. **Fase 8 — Usuarios, perfiles, estadísticas, competición, logros, certificados, carreras**.
9. **Fase 9 — Administración**.
10. **Fase 10 — Pruebas E2E, seguridad, rendimiento, accesibilidad, documentación y despliegue**.

## 7. Riesgos técnicos

| Riesgo | Impacto | Mitigación |
|---|---|---|
| Latencia perceptible al escribir | Alto | Actualización incremental del DOM (solo el carácter afectado), renderizado por bloques de palabras, sin frameworks de VDOM. |
| Teclas muertas (´ ¨) y teclados móviles | Alto (español) | Entrada vía `<input>` oculto con `beforeinput`/`compositionend`, no `keydown`. |
| Trampas (scripts, envíos manipulados) | Alto | Sesiones de prueba emitidas por servidor, replay de pulsaciones en servidor, límites de plausibilidad, uso único, registro de eventos. |
| Escalado del multijugador | Medio | Gestor de salas en memoria tras una interfaz; documentar escalado con Redis pub/sub. |
| Coste de rankings | Medio | Índices parciales + instantáneas en tabla `leaderboards` con TTL. |
| Derechos de contenido | Medio | Todo texto es original del proyecto; listas de palabras comunes propias. |
| Dependencia de Docker para desarrollo | Bajo | PGlite como alternativa sin instalación. |

## 8. Plan de trabajo

El progreso real (terminado / pendiente) se registra en `roadmap.md`.
