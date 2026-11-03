# API REST · ManiType

Base: `/api/v1`. Formato JSON. Autenticación por cookie de sesión `mt_session` (HttpOnly).
Toda petición que modifica estado (`POST/PUT/PATCH/DELETE`) exige:
- Cabecera `X-CSRF-Token` igual a la cookie `mt_csrf` (la emite cualquier `GET /api/...`).
- Cabecera `Origin` (si está presente) incluida en `APP_ORIGINS`.

Errores: `{ "error": { "code": "snake_case", "details"?: … } }`. Los códigos se traducen en la web (`apps/web/src/i18n/*.ts` → `errors`).

Límites: 300 peticiones/min por IP (global), 10/min en autenticación, 120/min creación de pruebas, 60/min envío de resultados, 30/min juegos, 20/min creación de salas.

## Autenticación y cuenta
| Método | Ruta | Auth | Descripción |
|---|---|---|---|
| POST | `/auth/register` | — | `{username, email, password, uiLanguage?, exerciseLanguage?}` → 201 `{user}` + cookie. 409 `username_taken`/`email_taken`, 403 `registration_closed`. |
| POST | `/auth/login` | — | `{identifier (usuario o email), password}` → `{user}`. 401 `invalid_credentials`, 403 `account_suspended`. |
| POST | `/auth/logout` | — | Revoca la sesión. 204. |
| GET | `/auth/me` | — | `{user \| null}`. |
| POST | `/me/password` | ✔ | `{currentPassword, newPassword}`. Cierra el resto de sesiones. |
| DELETE | `/me` | ✔ | `{password}`. Borra la cuenta y todos sus datos. |
| PATCH | `/me/profile` | ✔ | `{displayName?, avatar?, avatarColor?, country?, bio?, visibility?, showStats?}`. |
| PUT | `/me/settings` | ✔ | Ajustes parciales. 403 `theme_locked` si el tema no está desbloqueado. |
| GET | `/users/:username` | — | Perfil público. Si es privado: `{username, private: true}`. |

`user` = `{id, username, role, createdAt, profile{displayName, avatar, avatarColor, country, bio, visibility, showStats, xp, level{level, xp, currentLevelXp, nextLevelXp, progress}, currentStreak, longestStreak}, settings{…}, unlockedThemes[]}`. Nunca incluye email ni hash.

## Pruebas (resultados verificados)
| Método | Ruta | Auth | Descripción |
|---|---|---|---|
| POST | `/tests` | ✔ | Emite una sesión. Body: `{kind: test\|practice\|lesson\|challenge, mode, language, layout?, durationSeconds? (5–600), wordCount? (1–500), difficulty?, letters?, weakKeys?, customText?, customAsWordList?, stopOnError?, exerciseId? (lesson), challengeId? (challenge)}` → `{test{id, text, kind, mode, language, layout, durationSeconds, wordCount, stopOnError, isRanked}}`. |
| POST | `/tests/:id/result` | ✔ | `{log: [[t, k], …]}` → resultado oficial (ver abajo). 400 `invalid_log`/`test_incomplete`, 404, 409 `test_already_submitted`, 410 `test_expired`, 422 `result_rejected` (+ `details` con las señales). |
| GET | `/me/results` | ✔ | `?kind&mode&language&limit&offset`. |

Respuesta de `/result`: `{result{wpm, rawWpm, cpm, rawCpm, accuracy, consistency, correctChars, uncorrectedErrors, typedKeystrokes, correctKeystrokes, errors, backspaces, corrections, elapsedMs, score, id, status (valid\|flagged), flags[], isRanked, xpAwarded, createdAt}, timeline[{second, wpm, raw, errors}], personalRecord{category, isNew, previousWpm} \| null, progress{xpAwarded, levelBefore, levelAfter, streak, achievements[]}, lesson \| null, challenge \| null}`.

Una prueba es **clasificatoria** si `kind=test`, `mode=words`, duración 15/30/60/120 s, sin `stopOnError` y dificultad normal.

## Contenido
| Método | Ruta | Descripción |
|---|---|---|
| GET | `/texts/random?language&type=phrase\|paragraph&difficulty?&count?` | Textos publicados (invitados). |
| GET | `/courses?language?` | Cursos con progreso del usuario si hay sesión. |
| GET | `/courses/:slug` | Curso con lecciones y progreso. |
| GET | `/lessons/:id` | Lección con ejercicios y progreso. |

## Estadísticas y entrenamiento
| Método | Ruta | Auth | Descripción |
|---|---|---|---|
| GET | `/me/stats/summary` | ✔ | `?language&mode&kind&from&to` → totales, medias, mejores y desglose por idioma/modo/tipo. |
| GET | `/me/stats/evolution` | ✔ | Igual + `granularity=day\|week\|month` → puntos por periodo. |
| GET | `/me/stats/keys` | ✔ | `?language` → intentos, errores y latencia por tecla. |
| GET | `/me/training` | ✔ | `?language` → informe del entrenamiento inteligente (`analyzeTraining`). |
| GET | `/stats/global` | — | Cifras reales de la portada. |
| GET | `/settings/public` | — | `{announcement, registrationOpen, racesEnabled}`. |
| GET | `/achievements` | — | Catálogo; con sesión incluye `unlockedAt` y `progress`. |

## Competición
| Método | Ruta | Auth | Descripción |
|---|---|---|---|
| GET | `/leaderboards?type=speed\|accuracy\|score\|xp&language&duration=15\|30\|60\|120&period=all\|weekly\|monthly` | — | Ranking (instantánea con TTL). Incluye `me` si hay sesión. |
| GET | `/records?language` | — | Top 3 histórico por duración. |
| GET | `/challenges?language` | — | Desafíos activos (se crean bajo demanda). |
| GET | `/challenges/:id` | — | Detalle + clasificación + `text` (los invitados lo escriben en el navegador, sin ranking). |
| GET | `/races` | — | Salas públicas en espera (`host`, `hostGuest`). |
| POST | `/races/guest` | — | Prepara la identidad de invitado (cookie `mt_guest`) → `{guest}`. Con sesión devuelve `{guest:false}`. |
| POST | `/races` | — | `{language, isPrivate?}` → `{code}`. Sin sesión crea la identidad de invitado. 429 `too_many_rooms` si la IP ya tiene 10 salas en espera. |
| GET | `/me/races` | ✔ | Historial de carreras (solo usuarios). |
| WS | `/ws/races/:code[?name=apodo]` | sesión o `mt_guest` | Ver protocolo abajo. Los invitados indican su apodo en `name`. |

### Protocolo WebSocket de carreras
Cliente → servidor: `{type:'ready', ready}`, `{type:'start'}` (anfitrión), `{type:'progress', position, wpm}`, `{type:'finish', log}`.
Servidor → cliente: `{type:'welcome', pid, name, guest}` (al entrar: identificador público propio), `{type:'state', serverTime, room{code, language, status: waiting\|countdown\|running\|finished, host, hostPid, text, startAt, participants[{pid, username, guest, ready, connected, progress, wpm, accuracy, finished, disqualified, position, finishMs}]}}`, `{type:'result', outcome}` (usuarios: misma forma que `/tests/:id/result`), `{type:'result', guest:true, result}` (invitados: métricas validadas, sin guardar), `{type:'error', code}`.
La conexión exige `Origin` permitido (protección CSWSH) y una identidad: sesión o cookie de invitado. Errores de conexión: `guest_required`, `invalid_guest_name`, `room_not_found`, `room_full`, `race_in_progress`, `bad_origin`.

## Juegos
| Método | Ruta | Auth | Descripción |
|---|---|---|---|
| GET | `/games` | — | Juegos activos (+ récord propio). |
| POST | `/games/:slug/results` | ✔ | `{language, score, durationMs, wordsTyped, charsTyped, wpm, accuracy, levelReached}` → `{result, isRecord, previousBest, progress}`. 422 si no es plausible. Una partida con 0 puntos nunca es récord. |
| GET | `/games/:slug/leaderboard?period` | — | Mejor puntuación por usuario. |

## Certificados
| Método | Ruta | Auth | Descripción |
|---|---|---|---|
| GET | `/me/certificates` | ✔ | `{certificates[], eligible[]}`. |
| POST | `/me/certificates` | ✔ | `{resultId}` → 201 `{certificate}`. 422 si no cumple requisitos, 409 si ya existe. |
| GET | `/certificates/:code` | — | Verificación pública (`MT-XXXX-XXXX`). |

## Administración (`/admin`)
| Método | Ruta | Rol mínimo |
|---|---|---|
| GET | `/admin/overview` | editor |
| GET/POST/PATCH/DELETE | `/admin/content/:resource[/:id]` (`courses, lessons, exercises, texts, achievements, challenges`) | editor |
| GET/PATCH | `/admin/content/games\|languages[/:id]` (sin alta/baja) | admin |
| GET / PATCH | `/admin/users[/:id]` `{status?, role?}` (cambiar rol: superadmin) | admin |
| GET / POST | `/admin/reports/results[/:id]` `{decision: approve\|reject}` | admin |
| GET | `/admin/reports/security`, `/admin/audit` | admin |
| GET / POST | `/admin/certificates[/:id/revoke]` `{reason}` | admin |
| GET / PUT | `/admin/settings` | superadmin |

Toda mutación administrativa queda en `audit_logs`. Los listados de usuarios devuelven el email enmascarado (`j***@dominio`).

## Salud
`GET /api/health` → `{status: 'ok', db: 'pg'|'pglite'}`.
