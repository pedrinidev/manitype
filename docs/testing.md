# Pruebas y calidad

## Resumen (última ejecución: 2026-11-02)

| Suite | Herramienta | Pruebas | Resultado |
|---|---|---|---|
| Núcleo (`packages/core/test`) | Vitest | 53 | ✅ todas pasan |
| API – integración (`apps/api/test`) | Vitest + Fastify `inject` + PostgreSQL embebido (PGlite) + WebSocket real | 59 | ✅ todas pasan |
| Web – unitarias (`apps/web/test`) | Vitest + happy-dom | 29 | ✅ todas pasan |
| Web – interfaz E2E (`apps/web/e2e`) | Playwright + Google Chrome, instancia aislada (incluye axe-core WCAG 2.1 AA y teclado) | 21 | ✅ todas pasan |
| Tipos | `tsc` (strict) en core, API y web | — | ✅ sin errores |
| Build de producción | `npm run build` + servidor con CSP estricta | — | ✅ sin errores de consola |

Comandos:
```bash
npm test            # núcleo + API + web (Vitest)
npm run test:e2e    # Playwright (levanta su propia API con PGlite en :3100 y Vite en :5174)
npm run typecheck
```
Las pruebas E2E no tocan la base de datos de desarrollo: usan PostgreSQL embebido en memoria.

## Cobertura por requisito (`writing-block.md §13`)

| Requisito | Dónde se prueba |
|---|---|
| Cálculo de WPM / CPM | `core/test/metrics.test.ts` (ejemplo documentado, 5 caracteres = 1 palabra, modo tiempo) |
| Precisión, errores, retrocesos, correcciones | `metrics.test.ts` (sesión), `api/test/results.test.ts` (errores corregidos reales), `web/e2e/guest.spec.ts` (errores y correcciones en la interfaz) |
| Cronómetro / finalización | `metrics.test.ts` (límite de tiempo, fin con último carácter correcto), `web/test/typing.test.ts` |
| Guardado de resultados | `results.test.ts` (replay oficial, uso único, sesiones ajenas), `account.spec.ts` (resultado verificado en la interfaz) |
| Estadísticas | `results.test.ts` (resumen, evolución, teclas, informe de entrenamiento), `guest.spec.ts` y `account.spec.ts` |
| Rankings | `results.test.ts` (orden, idioma, periodo, privacidad, exclusión de marcados, moderación) |
| Autenticación | `auth.test.ts` (registro, login, logout, cambio de contraseña, borrado, sesiones, rate limit) |
| Permisos | `admin.test.ts` (editor/admin/superadmin, auditoría, configuración), `account.spec.ts` |
| Seguridad | `auth.test.ts` (CSRF, Origin, cabeceras), `results.test.ts` y `core/test/rules.test.ts` (antitrampas), `races.test.ts` (CSWSH) |
| Distribuciones de teclado | `rules.test.ts` (ES/EN, teclas muertas, AltGr, dedos) |
| Casos extremos | registros vacíos/desordenados/caracteres de control, ritmos inhumanos o robóticos, resultados más rápidos que el reloj del servidor, sesiones caducadas o reutilizadas, textos personalizados con HTML, perfiles privados |
| Multijugador | `api/test/races.test.ts` (WebSocket real, posiciones, descalificación, invitados: cookie, apodos, validación sin persistencia) y `web/e2e/race.spec.ts` (usuario registrado contra invitado en dos navegadores) |
| Typing Rally | `core/test/rules.test.ts` (rivales, puntos, niveles, distancias), `core/test/metrics.test.ts` (Retroceso ignorado en modo bloquear), `web/test/raceTrack.test.ts` (pista, semáforo, sin retroceso), `guest.spec.ts` (nivel elegido, error corregido, victoria y selector al repetir) |
| Portadas de los juegos | `web/test/covers.test.ts` (escena propia por juego, mismo arte que el juego, tamaños, icono de reserva) y `e2e/a11y.spec.ts` (Juegos, inicio y pantallas de inicio sin infracciones WCAG) |
| Cometas de Palabras | `core/test/rules.test.ts` (puntos, combo, oleadas, plausibilidad), `guest.spec.ts` (atrapar una cometa sin estallidos, perder las vidas, récord) |
| Heladería de Palabras | `core/test/rules.test.ts` (niveles, propinas, rapidez, plausibilidad), `account.spec.ts` (servir dos clientes, cierre al perder las estrellas, puntuación guardada y ranking) |
| Academia, desafíos, juegos, certificados | `results.test.ts`, `guest.spec.ts` (también desafío como invitado), `account.spec.ts` |

## Hallazgos corregidos gracias a las pruebas
- La prueba terminaba aunque el último carácter fuera incorrecto (no se podía corregir). Ahora termina cuando la última posición es correcta.
- Las etiquetas de los formularios no estaban asociadas a sus campos (`id` vacío): fallo de accesibilidad detectado por las pruebas E2E.
- Tipos de parámetro inconsistentes en la consulta de moderación (`$2` como `text` y `varchar`).
- La cabecera se desbordaba a 1366 px y la barra espaciadora del teclado en pantalla se dibujaba sin ancho (revisión visual).
- `upgrade-insecure-requests` rompía despliegues HTTP: ahora solo se envía con HTTPS.
- Revisión del usuario (2026-11-02):
  - En Word Challenge las letras erróneas se acumulaban sin límite y la palabra salía del contenedor (la página llegaba a 1836 px de ancho a 1366 px). Ahora se muestran como máximo 5 letras de más y el escenario recorta su contenido. (Después el juego se sustituyó por Globos de Palabras.)
  - Al terminar una prueba o práctica se podía bajar a una zona vacía: la tabla accesible del gráfico (`sr-only`) ignoraba `height` por ser una tabla y alargaba la página una fila por segundo de prueba. Ahora va dentro de un contenedor que la recorta, y las páginas sin pie reducen su margen inferior.
  - Una partida con 0 puntos se anunciaba como «¡Nuevo récord!».
- Segunda revisión del usuario (2026-11-02):
  - En Typing Rally los coches retrocedían. Dos causas, medidas fotograma a fotograma: (1) en modo bloquear el error no se escribe, así que el Retroceso con el que el jugador «corregía» borraba una letra correcta y el coche volvía atrás; ahora el motor ignora los retrocesos en ese modo y la pista nunca mueve un coche hacia atrás; (2) el dibujo tenía el maletero más largo que el capó y parecía ir marcha atrás; se rediseñó mirando claramente a la meta.
  - Word Challenge no se entendía: se sustituyó por Globos de Palabras (hoy Cometas de Palabras).
  - Se podía apuntar a un globo que aún no era visible (por debajo del borde): ahora solo cuentan los visibles.
  - Escapa de la Lava se retiró por accesibilidad (lava, altura y encierro podían incomodar a personas con pirofobia, acrofobia o claustrofobia) y se sustituyó por Heladería de Palabras; los principios quedan en `modules.md`.
  - Globos de Palabras se adaptó para personas con globofobia: ahora son cometas que se atrapan con suavidad (sin estallidos, confeti ni sacudidas). La migración `006` renombra el juego y su logro conservando historial y ranking (verificado en la base de datos de desarrollo: mismo id).
  - Prueba E2E inestable: Playwright escribía con intervalos tan regulares que el antitrampas marcaba el resultado como robótico y no daba logros. Las pruebas con resultado validado por el servidor usan ahora `typeHuman` (ritmo variable).

## Accesibilidad
`e2e/a11y.spec.ts` audita con axe-core (WCAG 2.0/2.1 A y AA) 17 pantallas en tema oscuro y claro, y comprueba el teclado (flechas en pestañas y grupos de opciones, Escape en el menú móvil). Cualquier infracción hace fallar la suite.

## Revisión de QA
La revisión completa (método, 30 hallazgos corregidos y lo comprobado sin incidencias) está en `qa.md`.

## Revisión visual
`MANITYPE_SCREENSHOTS=<carpeta> npx playwright test -c apps/web/playwright.config.ts e2e/visual.spec.ts` genera capturas de todas las pantallas (escritorio y móvil) en una instancia aislada.

## Pendiente de calidad
- Auditoría de rendimiento con Lighthouse (la accesibilidad ya se audita con axe en cada ejecución de la suite E2E).
- Pruebas de carga del servidor de carreras.
