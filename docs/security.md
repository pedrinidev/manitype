# Seguridad y prevención de trampas

## Cuentas y sesiones
- **Contraseñas**: `scrypt` nativo (N = 2^16, r = 8, p = 1, sal de 16 bytes, clave de 64 bytes). Los parámetros se guardan en el hash y se re‑hashea al iniciar sesión si cambia el coste. Mínimo 8 y máximo 128 caracteres; la web muestra la fortaleza.
- **Sesiones**: token aleatorio de 256 bits en cookie `HttpOnly`, `SameSite=Lax`, `Secure` en producción; en BD solo se guarda su SHA‑256. Caducidad deslizante de 30 días. El cambio de contraseña cierra las demás sesiones; la suspensión las elimina todas.
- **Enumeración de usuarios**: el login devuelve el mismo error para usuario inexistente o contraseña errónea y calcula igualmente un hash (tiempo constante).
- **Login fallido**: queda registrado en `security_events` (sin la contraseña).

## Peticiones
| Amenaza | Medida |
|---|---|
| SQL Injection | Solo consultas parametrizadas. Los identificadores dinámicos (CRUD de administración, actualizaciones parciales) salen de listas blancas en código. |
| XSS | La web nunca usa `innerHTML` con datos: todo se inserta como nodos de texto (`lib/dom.ts`). CSP estricta (`default-src 'self'`, `script-src 'self'`, sin scripts en línea). |
| CSRF | `SameSite`, token *double submit* (`mt_csrf` + `X-CSRF-Token`) y comprobación de `Origin` en toda petición que modifica estado. |
| CSWSH (WebSocket) | La conexión de carreras exige `Origin` permitido y una identidad: sesión o cookie de invitado `mt_guest`. |
| Abuso | `@fastify/rate-limit`: global y por ruta (auth, pruebas, juegos, salas, identidad de invitado). Una sala en espera por identidad y máx. 10 por IP. Límite de cuerpo 256 KB (1 MB para registros de pulsaciones). |
| Cabeceras | `@fastify/helmet`: CSP, `X-Content-Type-Options`, `Referrer-Policy`, `frame-ancestors 'none'`, HSTS. |
| Marco (`<iframe>`) | Por defecto `frame-ancestors 'none'` + `X-Frame-Options`. `FRAME_ANCESTORS` abre la excepción a orígenes concretos (`'self'` + la lista) y quita `X-Frame-Options`, que no sabe nombrar a un tercero. `parseFrameAncestors()` rechaza al arrancar todo lo que no sea un origen completo y explícito —`*`, `https:`, comodines, rutas, `;`— y en producción exige https. Pruebas: `frame.test.ts`, `config.test.ts`. |
| Aviso a la página contenedora | Dentro de un marco, `app/embed.ts` envía la ruta y el título por `postMessage` **solo al origen que contiene a ManiType** (`ancestorOrigins`, o el del referrer, guardado en `sessionStorage`), nunca a `*`: la ruta puede llevar el código de una carrera o un nombre de usuario. Si el origen no se puede determinar con certeza, no se envía nada. |
| Entradas | `zod` en todos los cuerpos, parámetros y consultas (`.strict()` rechaza campos desconocidos). Restricciones `CHECK` en la base de datos como segunda barrera. |
| Archivos estáticos | Servidor propio con normalización de rutas y confinamiento a la carpeta de build (sin *path traversal*). |

## Permisos
Roles `user < editor < admin < superadmin`, verificados en el servidor en cada petición (`requireRole`).
- Editor: contenido (cursos, lecciones, ejercicios, textos, logros, desafíos).
- Admin: además usuarios (suspender), juegos, idiomas, reportes, certificados, auditoría.
- Superadmin: además cambio de roles y configuración general.
- Nadie puede modificar su propia cuenta desde el panel; solo el superadmin actúa sobre otros administradores.
- Los administradores no ven contraseñas ni emails completos (se enmascaran).
- Toda acción administrativa se registra en `audit_logs`.

## Integridad de resultados
El servidor **no confía en las métricas del navegador** (ver `metrics.md`):
1. El servidor emite la prueba y guarda el texto (`typing_tests`), con caducidad.
2. El cliente envía solo el registro de pulsaciones `[t, tecla]`.
3. El servidor valida su forma (`checkLogShape`), lo reproduce con el mismo motor (`replay`) y calcula las métricas.
4. `validateResult` rechaza: WPM > 300, mediana de intervalos < 25 ms, > 25 pulsaciones/s, o duración mayor que el tiempo real transcurrido en el servidor desde la emisión. Marca para revisión: WPM > 220 y ritmo robótico (desviación de intervalos < 3 ms).
5. Cada sesión es de **uso único** (`typing_test_results.test_id` único + estado de la prueba bajo bloqueo `FOR UPDATE`).
6. Los resultados marcados no puntúan ni dan XP hasta que un administrador los aprueba; los rechazados se registran en `security_events`.
7. Se guarda el registro de pulsaciones de las pruebas clasificatorias y marcadas para auditoría.
8. Carreras: la posición se decide por la hora de llegada medida por el servidor y cada llegada pasa por el mismo replay, también la de los invitados. Las llegadas rechazadas se registran en `security_events` (`race_result_rejected`).

## Invitados en competición (ADR‑010)
- **Identidad**: token aleatorio de 192 bits en la cookie `mt_guest` (`HttpOnly`, `SameSite=Lax`, `Secure` en producción, 30 días). El servidor no la guarda: la clave del participante es su SHA‑256 y a los demás clientes solo se envía un identificador público aleatorio por sala (`pid`).
- **Apodo**: 3–20 letras o números de cualquier alfabeto; espacios, `.`, `-` y `_` solo en medio (`normalizeGuestName`). Se rechazan caracteres de control, de ancho cero y de dirección de texto. Si dos personas de la misma sala eligen el mismo, el servidor añade un número. Se muestra siempre con la etiqueta «invitado».
- **Sin persistencia ni recompensas**: los invitados no aparecen en `race_participants`, rankings, desafíos ni logros, y no ganan XP. Así no pueden ensuciar las clasificaciones ni suplantar a usuarios registrados.
9. Juegos: validación de plausibilidad (puntos por carácter según nivel, WPM ≤ 250, volumen de escritura); los juegos no alimentan los rankings de pruebas. Un replay completo de juegos queda como mejora futura (`roadmap.md`).

## Configuración y publicación del código
- `loadConfig` valida todas las variables al arrancar. En producción rechaza las contraseñas de ejemplo publicadas en `.env.example` y exige al menos 12 caracteres para el superadministrador inicial.
- `docker-compose.yml` no tiene contraseñas por defecto: `POSTGRES_PASSWORD` es obligatoria.
- Los registros del servidor no guardan la *query string* de las URL (puede llevar el apodo de un invitado).
- `npm run check:secrets` comprueba antes de publicar que ningún secreto de `.env` está en el código (ver `deployment.md`).
- Detalle de la revisión de QA en `qa.md`.

## Privacidad
- Datos personales mínimos: usuario, email (solo para la cuenta), país opcional.
- Rankings y perfiles muestran solo usuario, país (si el perfil es público) y nivel. Un perfil privado aparece en rankings sin enlace ni país.
- Borrado de cuenta con eliminación en cascada.
- Fuentes tipográficas autoalojadas (sin peticiones a terceros).
