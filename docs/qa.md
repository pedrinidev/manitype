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

## Comprobado sin incidencias

- 23 peticiones malformadas a la API: respuestas 400/403/404/413 correctas, ninguna 500.
- Usuarios y emails únicos sin distinguir mayúsculas (no se puede registrar «Admin» si existe «admin»).
- WebSocket con mensajes de 1 MB como máximo; contenedor Docker sin privilegios (`USER node`); CSP estricta.
- Ningún secreto real, email personal ni ruta local en los archivos del proyecto (`.env` está excluido).
- La consola muestra un 404 al verificar un certificado inexistente: es la respuesta correcta de la API.
- Las lecciones del curso de español se muestran en español aunque la interfaz esté en inglés: el contenido sigue el idioma del curso, a propósito.
