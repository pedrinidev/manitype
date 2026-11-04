# Revisión de QA (2026-11-02)

Revisión completa del proyecto a petición del usuario. Todos los hallazgos se corrigieron y la mayoría tienen una prueba automática que evita que vuelvan.

## Cómo se revisó

| Técnica | Alcance |
|---|---|
| Auditoría de dependencias | `npm audit` y `npm outdated` en todo el monorepo. |
| Rastreo en navegador (Playwright + Chrome) | 26 rutas × español/inglés × tema claro/oscuro × escritorio (1366 px)/móvil (390 px): errores de consola, peticiones fallidas, desbordamiento horizontal, `h1`, `lang`, ids duplicados, enlaces y botones sin nombre, texto español en la interfaz inglesa. |
| Accesibilidad automática | axe-core (WCAG 2.0/2.1 A y AA) en todas las rutas y en ambos temas, más un cálculo propio de contraste de los 9 temas. |
| Pruebas de API con entradas malformadas | 23 peticiones (UUID inválidos, parámetros fuera de rango, JSON roto, campos extra, sin CSRF, cuerpo de 400 KB). Ninguna produjo un error 500. |
| Revisión de código | Seguridad, configuración, ciclo de vida de los juegos, teclado y casos límite. |
| Publicación en GitHub | Búsqueda de secretos, datos personales y rutas locales en todos los archivos del proyecto. |

## Hallazgos y correcciones

| # | Severidad | Área | Hallazgo | Corrección | Prueba |
|---|---|---|---|---|---|
| 1 | Alta | Seguridad | En producción se aceptaba como contraseña del superadministrador la de ejemplo de `.env.example`, que es pública al publicar el código: cualquiera podría entrar como superadministrador. | `loadConfig` rechaza en producción las contraseñas de ejemplo (`EXAMPLE_SECRETS`). | `api/test/config.test.ts` |
| 2 | Alta | Seguridad | `docker-compose.yml` usaba la contraseña de base de datos `manitype_dev` si faltaba la variable, también en el perfil de producción. | `POSTGRES_PASSWORD` es obligatoria (`${POSTGRES_PASSWORD:?…}`) y el servidor rechaza esa contraseña en producción. | `config.test.ts` |
| 3 | Media | Seguridad | La contraseña del superadministrador inicial no tenía longitud mínima. | Mínimo 12 caracteres. | `config.test.ts` |
| 4 | Media | Dependencias | `ws` 8.18.3 con dos vulnerabilidades altas (fuga de memoria y DoS por fragmentos). Era la copia usada por las pruebas; el servidor ya usaba 8.22.1. | Actualizada y fijada (`^8.22.1`); `npm audit`: 0 vulnerabilidades. También `@fastify/rate-limit` 11.2.2. | `npm audit` |
| 5 | Media | Operación | `/api/health` respondía «ok» con la base de datos caída (comprobado al detenerse Docker): el `HEALTHCHECK` daba por sano un servidor inservible. | Ejecuta `SELECT 1` con límite de 2 s y responde 503 si falla. | `api/test/health.test.ts` |
| 6 | Baja | Privacidad | Los registros del servidor guardaban la URL completa, incluido el apodo de los invitados en `?name=`. | Serializador de peticiones sin *query string*. | — |
| 7 | Baja | Seguridad | `next` del inicio de sesión aceptaba `/\dominio` (los navegadores lo tratan como otro dominio y la navegación fallaba). | Solo rutas internas, sin barra invertida ni espacios. | `web/test/a11y.test.ts` |
| 8 | Baja | Publicación | `.gitignore` no cubría claves, certificados ni carpetas de editores. | Patrones añadidos y comando `npm run check:secrets`. | Prueba manual positiva y negativa |
| 9 | Alta | Accesibilidad | Texto tenue (`--text-faint`) con contraste de 2,2–3,6:1 en los 9 temas (pistas, fechas, teclas del teclado en pantalla, pie). | Ajuste mínimo por tema hasta ≥ 4,5:1. | `e2e/a11y.spec.ts` |
| 10 | Alta | Accesibilidad | Color de acento con 3,5–4,1:1 en los temas claros (Papel, Arena, Sakura), y texto blanco sobre botones a 4,1:1. | Acento algo más oscuro en esos temas (≥ 4,5:1 en ambos sentidos). | `a11y.spec.ts` |
| 11 | Alta | Accesibilidad | El texto pendiente de escribir en las pruebas tenía poco contraste en todos los temas (es el contenido principal que hay que leer). | ≥ 4,5:1 manteniendo la diferencia con el texto ya escrito. | `a11y.spec.ts` |
| 12 | Media | Accesibilidad | Colores de éxito, error y aviso con poco contraste en temas claros. | Ajustados por tema. | `a11y.spec.ts` |
| 13 | Media | Accesibilidad | Etiquetas de acento, de estado y de nivel de lección con poco contraste sobre su fondo tintado. | El texto se mezcla con el color de texto del tema. | `a11y.spec.ts` |
| 14 | Media | Accesibilidad | Con un color de acento personalizado claro, el texto de los botones quedaba ilegible (blanco sobre amarillo). | `--accent-contrast` se calcula (negro o blanco) en `store.ts` y en `theme-init.js`. | `a11y.test.ts` |
| 15 | Media | Accesibilidad | Selector de nivel de Typing Rally: texto blanco sobre verde a 2,3:1. | Fondo seleccionado más oscuro (≥ 4,5:1 en los 10 tonos). | `a11y.spec.ts` |
| 16 | Media | Accesibilidad | Los 3 filtros de Estadísticas no tenían nombre accesible. | Helper `labelled()` en `ui.ts`. | `a11y.spec.ts` |
| 17 | Baja | Accesibilidad | El botón de idioma («ES») tenía un nombre accesible que no contenía el texto visible (WCAG 2.5.3). | «ES · Idioma de la interfaz». | `a11y.spec.ts` |
| 18 | Baja | Accesibilidad | Las opciones de avatar y color se anunciaban con ids internos y códigos hexadecimales. | «Avatar 3», «Color del avatar 5». | — |
| 19 | Media | Teclado | Los grupos de opciones (modo, duración, idioma, práctica, temas, avatar, nivel) no respondían a las flechas, como pide el patrón ARIA de radio. | `radioKeys()`: flechas, Inicio, Fin y foco *roving*, también cuando el grupo se vuelve a pintar. | `a11y.test.ts`, `a11y.spec.ts` |
| 20 | Media | Teclado | Las pestañas de Competición no se recorrían con flechas ni enlazaban con su panel. | Flechas, Inicio y Fin; `aria-controls` y `aria-labelledby`. | `a11y.spec.ts` |
| 21 | Baja | Teclado | Escape no cerraba el menú móvil y el foco no volvía al botón que abrió el menú. | Corregido para el menú móvil y el de la cuenta. | `a11y.spec.ts` |
| 22 | Baja | Idiomas | «Saltar al contenido» salía siempre en español (está en `index.html`). | Se traduce al cargar y al cambiar de idioma. | — |
| 23 | Baja | Idiomas | El aviso `noscript` solo estaba en español. | Bilingüe. | — |
| 24 | Media | Rendimiento | Al terminar una partida no se destruía el juego: Typing Rally seguía animando la pista en segundo plano (CPU y batería). | `GamePage` destruye la partida al mostrar el resultado. | E2E de juegos |
| 25 | Baja | Juegos | Heladería: al estrechar la ventana, un cliente podía quedar fuera de la pantalla. | Nunca hay menos huecos que el del cliente más a la derecha; se recalcula al irse cada cliente. | — |
| 26 | Baja | Móvil | Estadísticas: el botón de las recomendaciones se salía 13 px a 390 px. | La fila puede partirse en dos líneas. | Rastreo móvil |
| 27 | Baja | Móvil | Competición: la pestaña «Récords» quedaba oculta sin indicación de desplazamiento. | Pestañas compactas en pantallas estrechas. | Revisión visual |
| 28 | Baja | Competición | Un invitado podía jugar un desafío ya cerrado desde un enlace antiguo (a los usuarios el servidor les devolvía un error). | La página muestra «Este desafío ya ha terminado» para todos. | — |
| 29 | Baja | Datos de invitado | Tras renombrar Globos de Palabras a Cometas de Palabras, el récord local de los invitados se perdía. | Migración en `guestData.ts` (`RENAMED_GAMES`). | — |
| 30 | Baja | Móvil | En dispositivos táctiles, la pantalla de inicio de los juegos decía «pulsa una tecla». | Mensaje específico para pantallas táctiles. | — |
| 31 | Media | Lecciones | El teclado guía caía bajo la línea de flotación: la cabecera de la lección (migas, título y las dos tarjetas) ocupaba ~400 px y en un portátil obligaba a bajar a buscarlo, justo lo que hay que mirar al escribir. | Al escribir, esa cabecera se **pliega** en vez de solo atenuarse como en el speed test: atenuar deja el hueco ocupado, y el hueco era el problema. El documento pasa de 1294 px a 855 px y el teclado entra entero desde 700 px de alto. Vuelve sola al terminar el ejercicio, con la evaluación. | Medición en 700/760/800/900 px |
| 32 | Alta | Seguridad | `FRAME_ANCESTORS` se partía por comas sin validar: un `*`, un `https:` a secas o un comodín de subdominio habrían autorizado a **cualquier** sitio a enmarcar ManiType (secuestro de clics), y un `;` habría partido la cabecera CSP. | `parseFrameAncestors()`: solo orígenes completos y explícitos; en producción, solo https. Falla al arrancar, no en silencio. | `config.test.ts` (13 casos), `frame.test.ts` (cabecera por defecto y con origen) |
| 33 | Media | Lecciones | El plegado de la 31 iba atado a `is-typing`, que se apaga al pausar (Esc) y al reiniciar (Tab): la cabecera se desplegaba en cada pausa, el texto saltaba de 279 a 690 px y el teclado volvía a salirse. | `LessonPage` pone `.is-practicing` con la primera tecla (`onStart`) y la quita al salir la evaluación o un error. Pausar y reiniciar ya no la tocan. | Medición: texto en 279 px al escribir, pausar, reanudar y tras Tab; 60 lecciones × 3 anchos sin recortes en reposo |
| 34 | Media | Incrustación | Dentro de un marco, navegar por ManiType no movía la barra del navegador de la página contenedora: recargar devolvía a la pantalla inicial y el enlace no se podía compartir. | `app/embed.ts`: en cada `mount()` del enrutador avisa a la página contenedora (`embed:route`), dirigido solo a su origen. Fuera de un marco no hace nada. | `test/embed.test.ts` (6); recorrido en Chrome, WebKit y Firefox desde el portafolio |
| 35 | Media | Lecciones | Al ENTRAR a una lección, antes de escribir, el teclado guía seguía cortado: entre 165 px (1850×963) y 408 px (1280×720) dentro del portafolio. El pliegue de la 31/33 solo actuaba al escribir, y en pantallas bajas ni plegando cabía: las teclas medían 42 px fijos. | Objetivo e instrucciones empiezan plegados tras un botón «Objetivo e instrucciones» (`aria-expanded`, `hidden`), con la meta siempre visible junto a las insignias; título compacto; si aun así el teclado no cabe, la página sube hasta el ejercicio al cargarlo (solo si hace falta); y el teclado guía se encoge con el ALTO disponible (34 px por debajo de 800 px, 28 px por debajo de 680 px) en lección, prueba, práctica y desafío. | Lección, prueba y práctica en 1850×963, 1440×900, 1440×800, 1280×720, 1366×650 y 1024×768: teclado entero en todas; ninguna tecla con texto desbordado; E2E 21/21 |
| 36 | Baja | Lecciones | En la pantalla de resultados el teclado seguía a la vista bajo la evaluación aunque `LessonPage` lo ocultaba con `hidden`: el `display: flex` de `.lesson-keyboard` le ganaba al `[hidden]` del navegador. Mismo riesgo en la rejilla de tarjetas (`.grid-2`). | `.lesson-keyboard[hidden]` y `.lesson-info-grid[hidden]` → `display: none`, como ya hacían `.account-menu[hidden]` y `.rt [hidden]`. | Resultado de una lección completa: teclado oculto |
| 37 | **Alta** | Despliegue | `docker-compose.yml` no nombraba `FRAME_ANCESTORS` en `app.environment`: con `--profile prod`, el valor del `.env` no llegaba al contenedor y el marco del portafolio quedaba bloqueado (`frame-ancestors 'none'`). | Se nombra la variable. | `docker compose config` |
| 38 | Media | Memoria | Sin límites de memoria. Con 25 clientes y ~6.700 peticiones/s: app 198 MiB y Postgres 96 MiB. Node dimensiona el montón por la memoria de la máquina y retiene basura; Postgres reserva 128 MB de caché para una base de pocos MB. En un droplet compartido, un desborde podía llevarse procesos ajenos. | Topes (`deploy.resources.limits`: app 256 MB, db 160 MB), `NODE_OPTIONS=--max-old-space-size=192`, Postgres con `shared_buffers=64MB` y `max_connections=30`. | Misma carga con topes estrictos y sin swap: app 53 MiB, db 53 MiB, 0 errores, sin OOM; segunda ronda con el mismo pico |
| 39 | **Alta** | Despliegue | El compose publicaba `3000:3000` en todas las interfaces: en un droplet, Docker salta `ufw` y ManiType quedaba accesible por http sin pasar por el proxy TLS. Y el despliegue documentado compilaba la imagen en el droplet. | `infra/compose.prod.yml` sin puertos, en la red del proxy; imagen construida en GitHub Actions (`.github/workflows/deploy.yml`) y publicada en GHCR. | Reproducido con Nginx real: la app solo responde a través del proxy |
| 40 | Media | Cuentas | El registro decía que el email era «solo para recuperar tu cuenta», pero no existe recuperación: ni «olvidé mi contraseña» ni servicio de correo, y el administrador no puede restablecer contraseñas. Una promesa falsa, y un email guardado con un fin que no se cumplía. | El texto dice para qué sirve de verdad (entrar, igual que el usuario) y la ayuda de la contraseña avisa de que por ahora no se puede recuperar, en el registro y al cambiarla en Ajustes. La recuperación sigue pendiente en `roadmap.md`. | E2E de cuentas: 6/6 |
| 41 | Baja | Interfaz | La caja de errores de entrar y registrarse se veía vacía, como una barra rosa sobre el formulario: el `display` de `.notice` le ganaba al `[hidden]`. Mismo caso que el 36. | `.notice[hidden] { display: none; }`. | Barrido de 11 pantallas: ningún `[hidden]` visible; con credenciales incorrectas el error se sigue mostrando |

## Comprobado sin incidencias

- 23 peticiones malformadas a la API: respuestas 400/403/404/413 correctas, ninguna 500.
- Usuarios y emails únicos sin distinguir mayúsculas (no se puede registrar «Admin» si existe «admin»).
- WebSocket con mensajes de 1 MB como máximo; contenedor Docker sin privilegios (`USER node`); CSP estricta.
- Ningún secreto real, email personal ni ruta local en los archivos del proyecto (`.env` está excluido).
- La consola muestra un 404 al verificar un certificado inexistente: es la respuesta correcta de la API.
- Las lecciones del curso de español se muestran en español aunque la interfaz esté en inglés: el contenido sigue el idioma del curso, a propósito.
