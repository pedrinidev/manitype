# Módulos del sistema

## Paquete compartido `packages/core` (TypeScript puro, sin dependencias)

| Módulo | Archivo | Responsabilidad |
|---|---|---|
| Motor | `engine/session.ts` | `TypingSession`: máquina de estados por carácter (errores, retrocesos, borrar palabra, correcciones, modo bloquear en error). |
| Métricas | `engine/metrics.ts` | `replay()` → métricas oficiales, línea temporal por segundo y estadísticas por tecla/bigrama/palabra. Fórmulas en `metrics.md`. |
| Textos | `text/generator.ts`, `wordlists.ts`, `random.ts` | Generación determinista por semilla (palabras, números, puntuación, símbolos, letras, combinaciones, puntos débiles, personalizado, frases/textos). |
| Teclados | `layouts/layouts.ts` | Distribuciones ES/EN QWERTY con dedo por tecla, Mayús de la mano contraria y teclas muertas (á, é, ü…). Para añadir otra distribución basta con declarar sus filas. |
| Gamificación | `gamification/progression.ts`, `themes.ts` | XP, niveles, rangos de habilidad, rachas, certificados, reglas de logros y temas desbloqueables. |
| Entrenamiento | `training/recommendations.ts` | `analyzeTraining()` (teclas débiles/lentas, bigramas, palabras, tendencia, objetivos, subir de nivel) y `evaluateLesson()`. |
| Antitrampas | `anticheat/validate.ts` | `checkLogShape()`, `validateResult()`, `validateGameResult()`. |
| Juegos | `games/scoring.ts` | Puntuación de cada juego (compartida cliente/servidor) y reglas de Typing Rally (`RALLY`, `rallyRivalWpm`, `rallyScore`, `nextRallyLevel`) de Cometas de Palabras (`KITES`, `kiteWordPoints`, `kitesInWave`) y de Heladería de Palabras (`ICE_CREAM`, `iceCreamLevel`, `scoopPoints`); combo compartido (`comboMultiplier`). |
| Competición | `competition/guests.ts` | Validación del apodo de invitado (`normalizeGuestName`), igual en web y API. |

### Reglas de progresión (verificables)
- **XP por prueba**: `round((correctChars / 5) × (precisión/100)²)`, máximo 300. Solo resultados `valid`.
- **XP por lección**: 10 por estrella + 5 al aprobar (solo la mejora respecto a la marca anterior).
- **XP por juego**: `floor(puntos / 50)`, máximo 100.
- **Nivel**: XP necesaria para el nivel L = `25 × (L − 1)²` → `nivel = floor(√(XP/25)) + 1`.
- **Racha**: días UTC consecutivos con actividad (prueba, lección, juego, carrera).
- **Rangos**: principiante < 20 WPM ≤ básico < 35 ≤ intermedio < 55 ≤ avanzado < 80 ≤ experto.
- **Estrellas de ejercicio**: 1 si precisión ≥ mínima; 2 si además WPM ≥ objetivo; 3 si además precisión ≥ mínima + 5. Una lección se completa cuando todos sus ejercicios tienen ≥ 1 estrella; sus estrellas son el mínimo de las de sus ejercicios.
- **Certificados**: prueba clasificatoria válida de ≥ 60 s; básico 20 WPM/90 %, intermedio 35/92 %, avanzado 55/94 %, experto 80/95 %.
- **Logros**: reglas JSON (`tests_completed`, `wpm`, `accuracy`, `streak`, `words_typed`, `lessons_completed`, `games_played`, `game_score`, `challenges_completed`, `races_completed`, `races_won`, `level`, `practice_minutes`) evaluadas sobre agregados reales tras cada actividad.
- **Temas desbloqueables**: Océano (nivel 3), Bosque (5), Arena (8), Mono (12), Atardecer (logro 50 WPM), Neón (racha de 7 días), Sakura (99 % de precisión).

## Backend `apps/api`

Cada módulo sigue `routes.ts` (HTTP: validación zod y permisos) → `service.ts` (reglas) → `repository.ts` (SQL parametrizado).

| Módulo | Ruta | Notas |
|---|---|---|
| auth | `modules/auth` | Registro, login, logout, cambio de contraseña, borrado de cuenta. scrypt + sesiones opacas. |
| users | `modules/users` | Perfil público/privado, edición de perfil y ajustes (valida temas desbloqueados). |
| tests | `modules/tests` | Emisión de sesiones y guardado de resultados por replay; estadísticas, récords, lecciones, desafíos y XP en una transacción. |
| stats | `modules/stats` | Resumen, evolución, teclas, informe de entrenamiento, cifras globales. |
| academy | `modules/academy` | Cursos, lecciones, ejercicios y progreso por estrellas. |
| gamification | `modules/gamification` | XP, rachas y evaluación de logros (reutilizado por pruebas, juegos y carreras). |
| leaderboards | `modules/leaderboards` | Rankings velocidad/precisión/puntuación/nivel, semanal/mensual/histórico, récords; instantáneas con TTL. |
| challenges | `modules/challenges` | Desafíos diarios/semanales/mensuales creados de forma idempotente con semilla del periodo. |
| games | `modules/games` | Catálogo, resultados con validación de plausibilidad y rankings por juego. |
| races | `modules/races` | `RaceManager` (salas en memoria) + WebSocket; cada llegada se valida con el mismo `finalize()` que las pruebas. `guest.ts`: identidad de invitado por cookie; sus llegadas se validan con `replay` en memoria sin guardarse (ADR‑010). |
| certificates | `modules/certificates` | Elegibilidad, emisión con código verificable y verificación pública. |
| admin | `modules/admin` | CRUD genérico por definición de recurso (lista blanca de columnas), usuarios, moderación, certificados, auditoría y configuración. |
| platform | `modules/platform` | Ajustes globales (`registration_open`, `races_enabled`, `announcement`) y estadísticas públicas. |
| audit | `modules/audit` | `audit_logs` y `security_events`. |

Plugins: `session` (resolución de usuario y guardas de rol), `csrf` (double submit + Origin), `errors` (formato uniforme), `static` (servir la web en producción).

## Frontend `apps/web`

Patrón de componentes sin framework: cada página es una función `PageFactory` que devuelve `{ el, destroy?, title? }`; los componentes son funciones o clases que construyen DOM con `h()` (sin `innerHTML`).

| Capa | Carpeta | Contenido |
|---|---|---|
| Núcleo de app | `src/app` | `router` (History API + carga diferida), `store` (estado controlado: usuario, preferencias), `layout`, `routes`, `guestData` (datos de invitado en `localStorage`), `permissions`, `embed` (avisa a la página contenedora de cada cambio de pantalla cuando ManiType está dentro de un marco). |
| Librerías | `src/lib` | `dom`, `api` (cliente HTTP con CSRF), `i18n` (claves tipadas), `format`, `storage`. |
| Servicios | `src/services` | Único punto de consumo de la API (`api.ts`) y tipos de respuesta (`types.ts`). |
| Componentes | `src/components` | `TypingBox`, `Keyboard`, `inputCapture`, `Chart` (SVG), `ui` (modal, toast, controles, avatares), `icons`. |
| Funcionalidades | `src/features` | `home`, `test`, `practice`, `learn`, `games` (registro modular + 3 juegos: Typing Rally, Cometas de Palabras, Heladería de Palabras), `compete` (rankings, desafíos y carreras, abiertos a invitados), `stats`, `profile`, `settings`, `auth`, `certificates`, `admin`, `shared` (runner de pruebas y vista de resultados). |
| Carreras (UI) | `src/components/race` | `RaceTrack` (pista ilustrada con carriles, coches SVG con ruedas que giran según la distancia, semáforo de salida y medallas) y `car.ts`. La usan Typing Rally y las carreras multijugador. |
| Estilos | `src/styles` | `tokens.css` (9 temas), `base`, `components`, `layout`, `typing`, `pages`. |

### Typing Rally
- Carrera contra 3 rivales controlados por el juego. El coche del jugador avanza solo con caracteres correctos (`stopOnError`: hay que acertar para seguir; Retroceso se ignora porque el error nunca se escribe).
- **El jugador elige** en la pantalla de inicio el **nivel (1–10)**, de Principiante a Imparable, y la **distancia** (corta ≈ 90, media ≈ 170, larga ≈ 280 caracteres). El selector muestra el ritmo de los rivales y el multiplicador de puntos de cada nivel.
- Rivales al ritmo del nivel: WPM central `15 + 8 × (nivel − 1)` y rivales al 85 %, 100 % y 115 % de ese ritmo, con variación ondulante (±12 %) y tropiezos ocasionales de ~0,6 s.
- Al ganar se propone el nivel siguiente y al quedar último (o no llegar), el anterior; la elección se recuerda en el navegador. «Jugar otra vez» vuelve al selector.
- Puntos: `10 × caracteres correctos × multiplicador de nivel × bonificación por puesto (1,5 / 1,25 / 1,1 / 1) × precisión²`. Siempre dentro del límite de plausibilidad del servidor.
- Si todos los rivales llegan, la meta se cierra a los `finishGraceSeconds` (15 s, configurable en la tabla `games`).
- Los coches **nunca retroceden** en la pista (`RaceTrack` solo acepta progreso creciente) y miran claramente en el sentido de la marcha (capó largo delante, alerón y escape detrás, franja en flecha). En multijugador el progreso enviado son los caracteres correctos.
- Sustituye a Typing Invaders (migración `002_typing_rally.sql`).

### Cometas de Palabras
- Cometas de colores (rombo de dos tonos, varillas y cola con lacitos que ondea) suben por un cielo ilustrado (sol, nubes que se desplazan, colinas) con una palabra cada una. Escribir la palabra **atrapa** la cometa: da un giro suave y se desvanece con unos destellos y los puntos, sin estallidos. Si una se aleja por arriba se pierde una vida (3 al empezar).
- La primera letra fija la cometa visible más alta que empieza por ella; Retroceso la suelta. Un error rompe el combo y la palabra se balancea suavemente (sin sacudidas).
- Oleadas: `6 + 2 × (oleada − 1)` cometas, cada vez más rápidas y con palabras más largas. Las cometas doradas con corazón (si falta alguna vida) devuelven una vida.
- Puntos (`core/games/scoring.ts`, `kiteWordPoints`): `10 × letras × multiplicador de oleada × combo`, con combo de +5 % por cometa seguida hasta ×1,5.
- Historia: sustituyó a Word Challenge como Globos de Palabras (`003_word_balloons.sql`) y se adaptó para personas con globofobia (`006_word_kites.sql`): mismo juego, renombrado conservando su id, historial y ranking; el logro pasó a `kites_1500`.

### Heladería de Palabras
- Escena diurna al aire libre: toldo de rayas, escaparate con tarrinas de sabores, un heladero tras el mostrador y clientes en la acera.
- Cada cliente pide un helado; cada sabor es una palabra (en niveles altos, pedidos de 2 o 3 bolas). Escribirla sirve la bola en su cucurucho; con el pedido completo, el cliente salta de alegría, deja propina y se va.
- La primera letra elige al cliente que más tiempo lleva esperando con ese sabor; Retroceso lo suelta. Un error solo hace oscilar la burbuja y rompe la racha.
- Paciencia de `patienceSeconds` (13 s, configurable) menos 0,8 s por nivel (mínimo 7 s) y +3 s por bola extra. La barra va de verde a ámbar y la cara pasa de sonriente a neutra; si se cansa, el cliente se va y se pierde una de las 3 estrellas de valoración. 10 bolas seguidas sin fallar recuperan una estrella. Sin estrellas, la heladería cierra.
- Nivel `1 + ⌊clientes servidos / 8⌋`: más clientes a la vez (2 → 3 → 4), menos paciencia y palabras más largas.
- Propina por bola (`scoopPoints`): `10 × letras × multiplicador de nivel × racha (hasta ×1,5) × 1,25 si se sirve con más de media paciencia`.
- Sustituye a Escapa de la Lava (migración `005_ice_cream_shop.sql`; nuevo logro `icecream_2000`), que a su vez había sustituido a Typing Survival (`004_lava_escape.sql`).

### Principios de diseño de los juegos
Los juegos deben ser cómodos para cualquier persona:
- **Sin desencadenantes habituales de fobias**: fuego o lava (pirofobia), alturas o caídas (acrofobia), espacios cerrados (claustrofobia), arañas o insectos, agua profunda, oscuridad, globos (globofobia). Por este motivo se retiró Escapa de la Lava y Globos de Palabras pasó a ser Cometas de Palabras.
- **Sin estallidos ni explosiones repentinas**: los objetos se atrapan o se sirven con animaciones suaves.
- **Sin efectos de alarma**: nada de pantallas rojas, parpadeos, temblores ni sacudidas al fallar; la presión de tiempo se muestra con barras y expresiones amables.
- **Reglas que se entienden al instante** y escenas ilustradas propias.
- Respetan `prefers-reduced-motion`.

### Portadas de los juegos
- `features/games/covers.ts` dibuja una portada ilustrada por juego con su propio arte (`gameCover(slug, size)`): pista con los coches de Typing Rally, cometas con palabras en el cielo y la heladería con clientes pidiendo. Cada una enseña la mecánica con una palabra a medio escribir.
- Se usa en la tarjeta de Juegos (`tile`), en la portada de inicio (`mini`) y en la pantalla de inicio de cada juego (`hero`, con animación suave). Al pasar el ratón o con el foco, la escena se mueve; respeta `prefers-reduced-motion`.
- Es SVG y CSS (`styles/covers.css`, medidas en unidades de contenedor): sin archivos de imagen, se ve igual en cualquier ruta o subcarpeta donde se publique y en todos los temas. Es decorativa (`aria-hidden`): el nombre y la descripción del juego van en el texto de la tarjeta.
- El arte compartido entre juegos y portadas (cometa y clientes) vive en `features/games/art.ts`; el coche, en `components/race/car.ts`.
- Un juego nuevo sin portada propia muestra su icono hasta que se añada a `COVERS`.

### Opciones previas de un juego
`GameModule.setup()` (opcional) devuelve un `{ el, values() }` que `GamePage` muestra en la pantalla de inicio; sus valores se mezclan con la configuración del juego al empezar. Con opciones en pantalla solo Intro inicia la partida.

### Añadir un videojuego
1. Crear `features/games/<slug>.ts` que exporte un `GameModule` (`create(ctx) → { el, start, destroy }`).
2. Registrarlo en `features/games/registry.ts`.
3. Añadir su portada en `features/games/covers.ts` (opcional: sin ella se muestra el icono).
4. Añadir la fila en la tabla `games` (seed o panel de administración) y, si procede, su función de puntuación en `core/games/scoring.ts`.

### Añadir un idioma
1. Fila en `languages`, lista de palabras en `core/text/wordlists.ts` y combinaciones difíciles.
2. Distribución en `core/layouts/layouts.ts`.
3. Diccionario `apps/web/src/i18n/<código>.ts` con la forma `DictShape<typeof es>` (la compilación falla si falta alguna clave).
4. Curso y textos desde el panel de administración.
