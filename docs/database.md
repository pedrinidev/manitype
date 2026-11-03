# Base de datos (PostgreSQL 16)

Migraciones: `apps/api/migrations/*.sql` (aplicadas en orden por `npm run db:migrate`, registradas en `schema_migrations`).
Datos iniciales: `npm run db:seed` (idiomas, curso ES/EN, textos originales, logros, juegos y superadministrador desde variables de entorno). **El seed no crea usuarios ni resultados ficticios.**

## Convenciones
- Migraciones: `001_init.sql` (esquema completo), `002_typing_rally.sql` (Typing Rally sustituye a Typing Invaders: se desactivan el juego y su logro `invaders_2000`, sin borrar historial; el seed añade `typing-rally` y el logro `rally_2000`) y `003_word_balloons.sql` (Globos de Palabras sustituye a Word Challenge: se desactivan `word-challenge` y `challenge_1500`; el seed añade `word-balloons` y `balloons_1500`) y `004_lava_escape.sql` (Escapa de la Lava sustituye a Typing Survival: se desactivan `typing-survival` y `survival_2000`; el seed añade `lava-escape` y `lava_2000`) y `005_ice_cream_shop.sql` (Heladería de Palabras sustituye a Escapa de la Lava por accesibilidad: se desactivan `lava-escape` y `lava_2000`; el seed añade `ice-cream-shop` e `icecream_2000`) y `006_word_kites.sql` (Globos de Palabras pasa a Cometas de Palabras por accesibilidad: se **renombra** `word-balloons` → `word-kites` conservando id, historial y ranking, y el logro `balloons_1500` → `kites_1500` con la regla apuntando al nuevo slug, porque los logros de juego se evalúan por slug). Tras actualizar, `npm run db:seed` aplica las migraciones y el catálogo.
- Los participantes invitados de una carrera no se guardan: `race_participants` solo contiene usuarios registrados y `races.created_by` es `NULL` si la sala la creó un invitado.
- Claves primarias: `uuid` (`gen_random_uuid()`) para entidades de usuario expuestas en URLs (usuarios, pruebas, resultados, certificados, desafíos, carreras); `integer GENERATED ALWAYS AS IDENTITY` para catálogo.
- Auditoría: `created_at` y `updated_at` (`timestamptz`), este último mantenido por el trigger `set_updated_at()`.
- Unicidad de `username`/`email` sin distinguir mayúsculas mediante índices únicos sobre `lower(...)`.
- Restricciones `CHECK` para todos los enumerados y rangos.
- Borrado de cuenta: `ON DELETE CASCADE` desde `users` (derecho de supresión), salvo `audit_logs.actor_id` (`SET NULL`) para conservar la trazabilidad.

## Diagrama entidad‑relación

```mermaid
erDiagram
  users ||--|| user_profiles : tiene
  users ||--|| user_settings : tiene
  users ||--o{ sessions : abre
  users ||--o{ typing_tests : solicita
  typing_tests ||--o| typing_test_results : produce
  users ||--o{ typing_test_results : obtiene
  users ||--o{ typing_statistics : acumula
  users ||--o{ personal_records : posee
  typing_test_results ||--o{ personal_records : respalda
  languages ||--o{ courses : agrupa
  courses ||--o{ lessons : contiene
  lessons ||--o{ exercises : contiene
  users ||--o{ lesson_progress : registra
  lessons ||--o{ lesson_progress : mide
  languages ||--o{ texts : clasifica
  texts ||--o{ typing_tests : usado_en
  achievements ||--o{ user_achievements : otorga
  users ||--o{ user_achievements : desbloquea
  challenges ||--o{ challenge_results : recibe
  users ||--o{ challenge_results : participa
  challenges ||--o{ typing_tests : genera
  games ||--o{ game_results : registra
  users ||--o{ game_results : juega
  users ||--o{ certificates : obtiene
  typing_test_results ||--o{ certificates : acredita
  races ||--o{ race_participants : incluye
  users ||--o{ race_participants : corre
  users ||--o{ audit_logs : ejecuta
  users ||--o{ security_events : genera
```

## Tablas

### Identidad y cuentas
| Tabla | Columnas principales | Restricciones / índices |
|---|---|---|
| `languages` | `code` PK, `name`, `native_name`, `enabled` | — |
| `users` | `id` uuid, `username`, `email`, `password_hash`, `role` (user/editor/admin/superadmin), `status` (active/suspended), `last_login_at` | únicos `lower(username)`, `lower(email)`; CHECK formato de usuario |
| `sessions` | `id`, `user_id`, `token_hash` (SHA‑256), `user_agent`, `expires_at`, `last_seen_at` | único `token_hash`; índice `user_id`, `expires_at` |
| `user_profiles` | `user_id` PK/FK, `display_name`, `avatar`, `avatar_color`, `country`, `bio`, `visibility` (public/private), `show_stats`, `xp`, `current_streak`, `longest_streak`, `last_activity_date` | `xp ≥ 0` |
| `user_settings` | `user_id` PK/FK, `ui_language`, `exercise_language` (FK languages), `keyboard_layout`, `theme`, `accent_color`, `font_size`, `caret_style`, `stop_on_error`, `show_keyboard`, `sound_enabled`, `test_mode`, `test_duration` | CHECKs de rangos |

`level` **no se almacena**: se deriva de `xp` con la fórmula de `modules.md` (evita duplicación).

### Pruebas y estadísticas
| Tabla | Columnas principales | Restricciones / índices |
|---|---|---|
| `typing_tests` | `id` uuid, `user_id`, `kind` (test/practice/lesson/challenge/race), `mode`, `language`, `layout`, `duration_seconds`, `word_count`, `seed`, `target_text`, `text_id`, `lesson_id`, `exercise_id`, `challenge_id`, `race_id`, `stop_on_error`, `is_ranked`, `status` (issued/completed/rejected/expired), `issued_at`, `expires_at` | índice `(user_id, issued_at)`; parcial de pendientes `(expires_at) WHERE status='issued'` |
| `typing_test_results` | `id` uuid, `test_id` **único**, `user_id`, `language`, `kind`, `mode`, `duration_seconds`, `wpm`, `raw_wpm`, `cpm`, `raw_cpm`, `accuracy`, `consistency`, `correct_chars`, `uncorrected_errors`, `typed_keystrokes`, `errors`, `backspaces`, `corrections`, `elapsed_ms`, `score`, `xp_awarded`, `is_ranked`, `status` (valid/flagged/rejected), `flags` jsonb, `keystroke_log` jsonb | índices `(user_id, created_at DESC)`; parcial de ranking `(language, duration_seconds, created_at) WHERE is_ranked AND status='valid'` |
| `typing_statistics` | PK `(user_id, language, stat_type, item)`, `stat_type` (key/bigram/word), `attempts`, `errors`, `total_latency_ms` | CHECK `errors ≤ attempts` |
| `personal_records` | PK `(user_id, language, mode, category)` con `category` = `time:<s>` o `words:<n>`, `result_id`, `wpm`, `accuracy`, `achieved_at` | FK `result_id`; CHECK formato de categoría |

**Desnormalización justificada:** `typing_test_results` copia `user_id`, `language`, `kind`, `mode` y `duration_seconds` de `typing_tests`. Los resultados son inmutables (no hay anomalías de actualización) y así los rankings se resuelven con un índice parcial sin `JOIN`.

### Academia
| Tabla | Columnas principales | Restricciones / índices |
|---|---|---|
| `courses` | `id`, `slug` único, `language`, `layout`, `title`, `description`, `sort_order`, `is_published` | — |
| `lessons` | `id`, `course_id`, `slug`, `sort_order`, `level` (beginner…expert), `category`, `title`, `objective`, `instructions`, `new_keys`, `target_wpm`, `min_accuracy`, `is_published` | único `(course_id, slug)`; índice `(course_id, sort_order)` |
| `exercises` | `id`, `lesson_id`, `sort_order`, `kind` (drill/words/phrase/paragraph), `content` | índice `(lesson_id, sort_order)` |
| `lesson_progress` | PK `(user_id, lesson_id)`, `status`, `best_wpm`, `best_accuracy`, `stars` (0–3, mínimo de las estrellas de sus ejercicios), `attempts`, `exercise_stars` jsonb `{exerciseId: estrellas}`, `completed_at` | CHECK `stars BETWEEN 0 AND 3` |
| `texts` | `id`, `language`, `type` (phrase/paragraph), `title`, `content`, `char_count` (columna generada), `difficulty` (easy/medium/hard), `topic`, `source` (original/licensed), `license`, `attribution`, `is_published`, `created_by` | índice `(language, type, difficulty)` |

### Gamificación y competición
| Tabla | Columnas principales | Restricciones / índices |
|---|---|---|
| `achievements` | `id`, `code` único, `category`, `name` jsonb `{es,en}`, `description` jsonb, `icon`, `rule` jsonb, `xp_reward`, `reward_theme`, `is_active`, `sort_order` | — |
| `user_achievements` | PK `(user_id, achievement_id)`, `unlocked_at` | — |
| `challenges` | `id` uuid, `period` (daily/weekly/monthly), `language`, `mode`, `duration_seconds`, `seed`, `target_text`, `goal_wpm`, `goal_accuracy`, `xp_reward`, `starts_at`, `ends_at` | único `(period, language, starts_at)`; CHECK `ends_at > starts_at` |
| `challenge_results` | `id`, `challenge_id`, `user_id`, `best_result_id`, `best_wpm`, `best_accuracy`, `best_score`, `attempts`, `completed`, `completed_at` | único `(challenge_id, user_id)`; índice `(challenge_id, best_score DESC)` |
| `leaderboards` | `id`, `board_type` (speed/accuracy/score/xp), `language`, `duration_seconds`, `period` (all/weekly/monthly), `period_start`, `entries` jsonb, `computed_at` | único `(board_type, language, duration_seconds, period, period_start)` |
| `games` | `id`, `slug` único, `name` jsonb, `description` jsonb, `is_enabled`, `config` jsonb, `sort_order` | — |
| `game_results` | `id` uuid, `game_id`, `user_id`, `language`, `score`, `level_reached`, `wpm`, `accuracy`, `duration_ms`, `words_typed`, `status` | índices `(game_id, score DESC)`, `(user_id, game_id)` |
| `races` | `id` uuid, `code`, `language`, `target_text`, `status`, `is_private`, `created_by`, `started_at`, `finished_at` | índice `status` |
| `race_participants` | PK `(race_id, user_id)`, `position`, `wpm`, `accuracy`, `progress`, `finished_at` | — |
| `certificates` | `id` uuid, `code` único (verificable), `user_id`, `result_id`, `holder_name`, `wpm`, `accuracy`, `language`, `duration_seconds`, `category`, `issued_at`, `revoked_at`, `revoke_reason` | único `code`; único `(user_id, result_id)` |

`leaderboards` funciona como **instantánea** (caché persistente con `computed_at`) de consultas agregadas sobre `typing_test_results`. Las instantáneas se recalculan si tienen más de 60 s; por tanto todo ranking procede de resultados reales.

`certificates.holder_name` y sus métricas son una copia intencionada: un certificado es un documento inmutable que debe reflejar los datos en el momento de su emisión.

### Administración y seguridad
| Tabla | Columnas principales |
|---|---|
| `audit_logs` | `id` bigint, `actor_id` (SET NULL), `action`, `entity_type`, `entity_id`, `details` jsonb, `created_at` |
| `security_events` | `id` bigint, `user_id`, `event_type`, `severity` (info/warning/critical), `details` jsonb, `created_at` |
| `app_settings` | `key` PK, `value` jsonb, `updated_by`, `updated_at` |

## Consultas de ranking

Ranking de velocidad (mejor WPM por usuario, idioma y duración, periodo opcional):

```sql
SELECT DISTINCT ON (r.user_id) r.user_id, r.wpm, r.accuracy, r.created_at
FROM typing_test_results r
WHERE r.is_ranked AND r.status = 'valid'
  AND r.language = $1 AND r.duration_seconds = $2
  AND r.created_at >= $3
ORDER BY r.user_id, r.wpm DESC, r.created_at ASC;
```

Después se ordena por `wpm DESC` y se une a `users`/`user_profiles` para mostrar solo datos públicos (usuario, país, nivel). Los usuarios con perfil privado aparecen con su nombre de usuario, sin enlace a su perfil.
