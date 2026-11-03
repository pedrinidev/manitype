-- ManiType · esquema inicial
-- Documentación: docs/database.md

CREATE OR REPLACE FUNCTION set_updated_at() RETURNS trigger AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ------------------------------------------------------------------ Idiomas
CREATE TABLE languages (
  code         varchar(10) PRIMARY KEY CHECK (code ~ '^[a-z]{2}(-[A-Z]{2})?$'),
  name         varchar(40) NOT NULL,
  native_name  varchar(40) NOT NULL,
  enabled      boolean NOT NULL DEFAULT true,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER languages_updated BEFORE UPDATE ON languages FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ------------------------------------------------------------------ Usuarios
CREATE TABLE users (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  username       varchar(24) NOT NULL CHECK (username ~ '^[A-Za-z0-9_]{3,24}$'),
  email          varchar(254) NOT NULL CHECK (position('@' IN email) > 1),
  password_hash  text NOT NULL,
  role           varchar(16) NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'editor', 'admin', 'superadmin')),
  status         varchar(16) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
  last_login_at  timestamptz,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX users_username_lower_idx ON users (lower(username));
CREATE UNIQUE INDEX users_email_lower_idx ON users (lower(email));
CREATE TRIGGER users_updated BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE sessions (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  token_hash    char(64) NOT NULL UNIQUE,
  user_agent    varchar(200),
  created_at    timestamptz NOT NULL DEFAULT now(),
  last_seen_at  timestamptz NOT NULL DEFAULT now(),
  expires_at    timestamptz NOT NULL
);
CREATE INDEX sessions_user_idx ON sessions (user_id);
CREATE INDEX sessions_expires_idx ON sessions (expires_at);

CREATE TABLE user_profiles (
  user_id             uuid PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
  display_name        varchar(40) NOT NULL,
  avatar              varchar(32) NOT NULL DEFAULT 'keycap',
  avatar_color        varchar(7) NOT NULL DEFAULT '#ff6b4a' CHECK (avatar_color ~ '^#[0-9a-fA-F]{6}$'),
  country             char(2) CHECK (country ~ '^[A-Z]{2}$'),
  bio                 varchar(160) NOT NULL DEFAULT '',
  visibility          varchar(10) NOT NULL DEFAULT 'public' CHECK (visibility IN ('public', 'private')),
  show_stats          boolean NOT NULL DEFAULT true,
  xp                  integer NOT NULL DEFAULT 0 CHECK (xp >= 0),
  current_streak      integer NOT NULL DEFAULT 0 CHECK (current_streak >= 0),
  longest_streak      integer NOT NULL DEFAULT 0 CHECK (longest_streak >= 0),
  last_activity_date  date,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX user_profiles_xp_idx ON user_profiles (xp DESC);
CREATE TRIGGER user_profiles_updated BEFORE UPDATE ON user_profiles FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE user_settings (
  user_id            uuid PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
  ui_language        varchar(10) NOT NULL DEFAULT 'es' REFERENCES languages (code),
  exercise_language  varchar(10) NOT NULL DEFAULT 'es' REFERENCES languages (code),
  keyboard_layout    varchar(16) NOT NULL DEFAULT 'es-qwerty' CHECK (keyboard_layout IN ('es-qwerty', 'en-qwerty')),
  theme              varchar(24) NOT NULL DEFAULT 'midnight',
  accent_color       varchar(7) CHECK (accent_color ~ '^#[0-9a-fA-F]{6}$'),
  font_size          smallint NOT NULL DEFAULT 28 CHECK (font_size BETWEEN 16 AND 48),
  caret_style        varchar(10) NOT NULL DEFAULT 'line' CHECK (caret_style IN ('line', 'block', 'underline')),
  stop_on_error      boolean NOT NULL DEFAULT false,
  show_keyboard      boolean NOT NULL DEFAULT true,
  sound_enabled      boolean NOT NULL DEFAULT false,
  test_mode          varchar(16) NOT NULL DEFAULT 'words',
  test_duration      smallint NOT NULL DEFAULT 30 CHECK (test_duration BETWEEN 5 AND 600),
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER user_settings_updated BEFORE UPDATE ON user_settings FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ------------------------------------------------------------------ Academia y contenido
CREATE TABLE courses (
  id           integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  slug         varchar(64) NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9-]+$'),
  language     varchar(10) NOT NULL REFERENCES languages (code),
  layout       varchar(16) NOT NULL CHECK (layout IN ('es-qwerty', 'en-qwerty')),
  title        varchar(120) NOT NULL,
  description  text NOT NULL DEFAULT '',
  sort_order   integer NOT NULL DEFAULT 0,
  is_published boolean NOT NULL DEFAULT true,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX courses_language_idx ON courses (language, sort_order);
CREATE TRIGGER courses_updated BEFORE UPDATE ON courses FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE lessons (
  id            integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  course_id     integer NOT NULL REFERENCES courses (id) ON DELETE CASCADE,
  slug          varchar(64) NOT NULL CHECK (slug ~ '^[a-z0-9-]+$'),
  sort_order    integer NOT NULL DEFAULT 0,
  level         varchar(16) NOT NULL CHECK (level IN ('beginner', 'basic', 'intermediate', 'advanced', 'expert')),
  category      varchar(24) NOT NULL CHECK (category IN ('intro', 'theory', 'home_row', 'top_row', 'bottom_row', 'capitals', 'numbers', 'punctuation', 'symbols', 'combined', 'words', 'phrases', 'paragraphs', 'advanced')),
  title         varchar(120) NOT NULL,
  objective     text NOT NULL,
  instructions  text NOT NULL,
  new_keys      varchar(64) NOT NULL DEFAULT '',
  target_wpm    smallint NOT NULL DEFAULT 10 CHECK (target_wpm BETWEEN 1 AND 250),
  min_accuracy  smallint NOT NULL DEFAULT 90 CHECK (min_accuracy BETWEEN 50 AND 100),
  is_published  boolean NOT NULL DEFAULT true,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (course_id, slug)
);
CREATE INDEX lessons_course_order_idx ON lessons (course_id, sort_order);
CREATE TRIGGER lessons_updated BEFORE UPDATE ON lessons FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE exercises (
  id          integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  lesson_id   integer NOT NULL REFERENCES lessons (id) ON DELETE CASCADE,
  sort_order  integer NOT NULL DEFAULT 0,
  kind        varchar(16) NOT NULL CHECK (kind IN ('drill', 'words', 'phrase', 'paragraph')),
  content     text NOT NULL CHECK (char_length(content) BETWEEN 1 AND 5000),
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX exercises_lesson_order_idx ON exercises (lesson_id, sort_order);
CREATE TRIGGER exercises_updated BEFORE UPDATE ON exercises FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE lesson_progress (
  user_id                 uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  lesson_id               integer NOT NULL REFERENCES lessons (id) ON DELETE CASCADE,
  status                  varchar(16) NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'completed')),
  best_wpm                numeric(6, 2) NOT NULL DEFAULT 0,
  best_accuracy           numeric(5, 2) NOT NULL DEFAULT 0,
  stars                   smallint NOT NULL DEFAULT 0 CHECK (stars BETWEEN 0 AND 3),
  attempts                integer NOT NULL DEFAULT 0,
  exercise_stars          jsonb NOT NULL DEFAULT '{}',
  completed_at            timestamptz,
  created_at              timestamptz NOT NULL DEFAULT now(),
  updated_at              timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, lesson_id)
);
CREATE TRIGGER lesson_progress_updated BEFORE UPDATE ON lesson_progress FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE texts (
  id            integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  language      varchar(10) NOT NULL REFERENCES languages (code),
  type          varchar(16) NOT NULL CHECK (type IN ('phrase', 'paragraph')),
  title         varchar(120),
  content       text NOT NULL CHECK (char_length(content) BETWEEN 10 AND 5000),
  char_count    integer GENERATED ALWAYS AS (char_length(content)) STORED,
  difficulty    varchar(10) NOT NULL DEFAULT 'medium' CHECK (difficulty IN ('easy', 'medium', 'hard')),
  topic         varchar(32) NOT NULL DEFAULT 'general',
  source        varchar(16) NOT NULL DEFAULT 'original' CHECK (source IN ('original', 'licensed')),
  license       varchar(64),
  attribution   varchar(200),
  is_published  boolean NOT NULL DEFAULT true,
  created_by    uuid REFERENCES users (id) ON DELETE SET NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  CHECK (source = 'original' OR (license IS NOT NULL AND attribution IS NOT NULL))
);
CREATE INDEX texts_lookup_idx ON texts (language, type, difficulty) WHERE is_published;
CREATE TRIGGER texts_updated BEFORE UPDATE ON texts FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ------------------------------------------------------------------ Gamificación y competición (catálogos)
CREATE TABLE achievements (
  id            integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  code          varchar(48) NOT NULL UNIQUE CHECK (code ~ '^[a-z0-9_]+$'),
  category      varchar(24) NOT NULL DEFAULT 'general',
  name          jsonb NOT NULL,
  description   jsonb NOT NULL,
  icon          varchar(32) NOT NULL DEFAULT 'star',
  rule          jsonb NOT NULL,
  xp_reward     integer NOT NULL DEFAULT 0 CHECK (xp_reward BETWEEN 0 AND 10000),
  reward_theme  varchar(24),
  is_active     boolean NOT NULL DEFAULT true,
  sort_order    integer NOT NULL DEFAULT 0,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER achievements_updated BEFORE UPDATE ON achievements FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE user_achievements (
  user_id         uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  achievement_id  integer NOT NULL REFERENCES achievements (id) ON DELETE CASCADE,
  unlocked_at     timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, achievement_id)
);

CREATE TABLE challenges (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  period            varchar(10) NOT NULL CHECK (period IN ('daily', 'weekly', 'monthly')),
  language          varchar(10) NOT NULL REFERENCES languages (code),
  title             varchar(120) NOT NULL,
  mode              varchar(16) NOT NULL,
  duration_seconds  smallint NOT NULL CHECK (duration_seconds BETWEEN 5 AND 600),
  seed              bigint NOT NULL,
  target_text       text NOT NULL,
  goal_wpm          smallint NOT NULL CHECK (goal_wpm BETWEEN 1 AND 250),
  goal_accuracy     smallint NOT NULL CHECK (goal_accuracy BETWEEN 50 AND 100),
  xp_reward         integer NOT NULL DEFAULT 0 CHECK (xp_reward >= 0),
  starts_at         timestamptz NOT NULL,
  ends_at           timestamptz NOT NULL,
  created_by        uuid REFERENCES users (id) ON DELETE SET NULL,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_at > starts_at),
  UNIQUE (period, language, starts_at)
);
CREATE INDEX challenges_active_idx ON challenges (language, ends_at);
CREATE TRIGGER challenges_updated BEFORE UPDATE ON challenges FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE games (
  id           integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  slug         varchar(48) NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9-]+$'),
  name         jsonb NOT NULL,
  description  jsonb NOT NULL,
  is_enabled   boolean NOT NULL DEFAULT true,
  config       jsonb NOT NULL DEFAULT '{}',
  sort_order   integer NOT NULL DEFAULT 0,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER games_updated BEFORE UPDATE ON games FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ------------------------------------------------------------------ Pruebas y resultados
CREATE TABLE typing_tests (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  kind              varchar(16) NOT NULL CHECK (kind IN ('test', 'practice', 'lesson', 'challenge', 'race')),
  mode              varchar(16) NOT NULL CHECK (mode IN ('words', 'phrases', 'texts', 'numbers', 'punctuation', 'symbols', 'custom', 'letters', 'combos', 'weak')),
  language          varchar(10) NOT NULL REFERENCES languages (code),
  layout            varchar(16) NOT NULL,
  duration_seconds  smallint CHECK (duration_seconds BETWEEN 5 AND 600),
  word_count        smallint CHECK (word_count BETWEEN 1 AND 500),
  seed              bigint NOT NULL,
  target_text       text NOT NULL CHECK (char_length(target_text) BETWEEN 1 AND 20000),
  text_id           integer REFERENCES texts (id) ON DELETE SET NULL,
  lesson_id         integer REFERENCES lessons (id) ON DELETE SET NULL,
  exercise_id       integer REFERENCES exercises (id) ON DELETE SET NULL,
  challenge_id      uuid REFERENCES challenges (id) ON DELETE SET NULL,
  race_id           uuid,
  stop_on_error     boolean NOT NULL DEFAULT false,
  is_ranked         boolean NOT NULL DEFAULT false,
  status            varchar(16) NOT NULL DEFAULT 'issued' CHECK (status IN ('issued', 'completed', 'rejected', 'expired')),
  issued_at         timestamptz NOT NULL DEFAULT now(),
  expires_at        timestamptz NOT NULL,
  created_at        timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX typing_tests_user_idx ON typing_tests (user_id, issued_at DESC);
CREATE INDEX typing_tests_pending_idx ON typing_tests (expires_at) WHERE status = 'issued';

CREATE TABLE typing_test_results (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  test_id             uuid NOT NULL UNIQUE REFERENCES typing_tests (id) ON DELETE CASCADE,
  user_id             uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  language            varchar(10) NOT NULL REFERENCES languages (code),
  kind                varchar(16) NOT NULL,
  mode                varchar(16) NOT NULL,
  duration_seconds    smallint,
  wpm                 numeric(6, 2) NOT NULL CHECK (wpm >= 0),
  raw_wpm             numeric(6, 2) NOT NULL CHECK (raw_wpm >= 0),
  cpm                 numeric(7, 2) NOT NULL CHECK (cpm >= 0),
  raw_cpm             numeric(7, 2) NOT NULL CHECK (raw_cpm >= 0),
  accuracy            numeric(5, 2) NOT NULL CHECK (accuracy BETWEEN 0 AND 100),
  consistency         numeric(5, 2) CHECK (consistency BETWEEN 0 AND 100),
  correct_chars       integer NOT NULL CHECK (correct_chars >= 0),
  uncorrected_errors  integer NOT NULL CHECK (uncorrected_errors >= 0),
  typed_keystrokes    integer NOT NULL CHECK (typed_keystrokes >= 0),
  errors              integer NOT NULL CHECK (errors >= 0),
  backspaces          integer NOT NULL CHECK (backspaces >= 0),
  corrections         integer NOT NULL CHECK (corrections >= 0),
  elapsed_ms          integer NOT NULL CHECK (elapsed_ms > 0),
  score               integer NOT NULL CHECK (score >= 0),
  xp_awarded          integer NOT NULL DEFAULT 0 CHECK (xp_awarded >= 0),
  is_ranked           boolean NOT NULL DEFAULT false,
  status              varchar(10) NOT NULL CHECK (status IN ('valid', 'flagged', 'rejected')),
  flags               jsonb NOT NULL DEFAULT '[]',
  keystroke_log       jsonb,
  reviewed_by         uuid REFERENCES users (id) ON DELETE SET NULL,
  reviewed_at         timestamptz,
  created_at          timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX results_user_created_idx ON typing_test_results (user_id, created_at DESC);
CREATE INDEX results_ranked_idx ON typing_test_results (language, duration_seconds, created_at) WHERE is_ranked AND status = 'valid';
CREATE INDEX results_flagged_idx ON typing_test_results (created_at DESC) WHERE status = 'flagged';

CREATE TABLE typing_statistics (
  user_id           uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  language          varchar(10) NOT NULL REFERENCES languages (code),
  stat_type         varchar(8) NOT NULL CHECK (stat_type IN ('key', 'bigram', 'word')),
  item              varchar(32) NOT NULL,
  attempts          integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  errors            integer NOT NULL DEFAULT 0 CHECK (errors >= 0),
  total_latency_ms  bigint NOT NULL DEFAULT 0,
  updated_at        timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, language, stat_type, item),
  CHECK (errors <= attempts)
);

CREATE TABLE personal_records (
  user_id      uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  language     varchar(10) NOT NULL REFERENCES languages (code),
  mode         varchar(16) NOT NULL,
  category     varchar(16) NOT NULL CHECK (category ~ '^(time|words):[0-9]+$'),
  result_id    uuid NOT NULL REFERENCES typing_test_results (id) ON DELETE CASCADE,
  wpm          numeric(6, 2) NOT NULL,
  accuracy     numeric(5, 2) NOT NULL,
  achieved_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, language, mode, category)
);

CREATE TABLE challenge_results (
  id              integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  challenge_id    uuid NOT NULL REFERENCES challenges (id) ON DELETE CASCADE,
  user_id         uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  best_result_id  uuid REFERENCES typing_test_results (id) ON DELETE SET NULL,
  best_wpm        numeric(6, 2) NOT NULL DEFAULT 0,
  best_accuracy   numeric(5, 2) NOT NULL DEFAULT 0,
  best_score      integer NOT NULL DEFAULT 0,
  attempts        integer NOT NULL DEFAULT 0,
  completed       boolean NOT NULL DEFAULT false,
  completed_at    timestamptz,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  UNIQUE (challenge_id, user_id)
);
CREATE INDEX challenge_results_board_idx ON challenge_results (challenge_id, best_score DESC);
CREATE TRIGGER challenge_results_updated BEFORE UPDATE ON challenge_results FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE leaderboards (
  id                integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  board_type        varchar(16) NOT NULL CHECK (board_type IN ('speed', 'accuracy', 'score', 'xp')),
  language          varchar(10) NOT NULL,
  duration_seconds  smallint NOT NULL DEFAULT 0,
  period            varchar(10) NOT NULL CHECK (period IN ('all', 'weekly', 'monthly')),
  period_start      date NOT NULL,
  entries           jsonb NOT NULL DEFAULT '[]',
  computed_at       timestamptz NOT NULL DEFAULT now(),
  UNIQUE (board_type, language, duration_seconds, period, period_start)
);

CREATE TABLE game_results (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  game_id        integer NOT NULL REFERENCES games (id) ON DELETE CASCADE,
  user_id        uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  language       varchar(10) NOT NULL REFERENCES languages (code),
  score          integer NOT NULL CHECK (score >= 0),
  level_reached  smallint NOT NULL DEFAULT 1 CHECK (level_reached >= 1),
  wpm            numeric(6, 2) NOT NULL DEFAULT 0,
  accuracy       numeric(5, 2) NOT NULL DEFAULT 0 CHECK (accuracy BETWEEN 0 AND 100),
  duration_ms    integer NOT NULL CHECK (duration_ms > 0),
  words_typed    integer NOT NULL DEFAULT 0,
  xp_awarded     integer NOT NULL DEFAULT 0,
  status         varchar(10) NOT NULL DEFAULT 'valid' CHECK (status IN ('valid', 'flagged')),
  created_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX game_results_board_idx ON game_results (game_id, score DESC);
CREATE INDEX game_results_user_idx ON game_results (user_id, game_id);

CREATE TABLE races (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code         varchar(8) NOT NULL,
  language     varchar(10) NOT NULL REFERENCES languages (code),
  target_text  text NOT NULL,
  status       varchar(12) NOT NULL CHECK (status IN ('running', 'finished', 'cancelled')),
  is_private   boolean NOT NULL DEFAULT false,
  created_by   uuid REFERENCES users (id) ON DELETE SET NULL,
  started_at   timestamptz NOT NULL,
  finished_at  timestamptz,
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX races_started_idx ON races (started_at DESC);

CREATE TABLE race_participants (
  race_id      uuid NOT NULL REFERENCES races (id) ON DELETE CASCADE,
  user_id      uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  position     smallint CHECK (position >= 1),
  wpm          numeric(6, 2),
  accuracy     numeric(5, 2),
  result_id    uuid REFERENCES typing_test_results (id) ON DELETE SET NULL,
  finished_at  timestamptz,
  joined_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (race_id, user_id)
);
CREATE INDEX race_participants_user_idx ON race_participants (user_id);

ALTER TABLE typing_tests ADD CONSTRAINT typing_tests_race_fk FOREIGN KEY (race_id) REFERENCES races (id) ON DELETE SET NULL;

CREATE TABLE certificates (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code              varchar(16) NOT NULL UNIQUE,
  user_id           uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  result_id         uuid NOT NULL REFERENCES typing_test_results (id) ON DELETE CASCADE,
  holder_name       varchar(60) NOT NULL,
  wpm               numeric(6, 2) NOT NULL,
  accuracy          numeric(5, 2) NOT NULL,
  language          varchar(10) NOT NULL REFERENCES languages (code),
  duration_seconds  smallint NOT NULL,
  category          varchar(16) NOT NULL CHECK (category IN ('basic', 'intermediate', 'advanced', 'expert')),
  issued_at         timestamptz NOT NULL DEFAULT now(),
  revoked_at        timestamptz,
  revoke_reason     varchar(200),
  UNIQUE (user_id, result_id)
);
CREATE INDEX certificates_user_idx ON certificates (user_id);

-- ------------------------------------------------------------------ Administración y seguridad
CREATE TABLE audit_logs (
  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_id     uuid REFERENCES users (id) ON DELETE SET NULL,
  action       varchar(64) NOT NULL,
  entity_type  varchar(48) NOT NULL,
  entity_id    varchar(64),
  details      jsonb NOT NULL DEFAULT '{}',
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX audit_logs_created_idx ON audit_logs (created_at DESC);
CREATE INDEX audit_logs_actor_idx ON audit_logs (actor_id);

CREATE TABLE security_events (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id     uuid REFERENCES users (id) ON DELETE SET NULL,
  event_type  varchar(48) NOT NULL,
  severity    varchar(10) NOT NULL DEFAULT 'info' CHECK (severity IN ('info', 'warning', 'critical')),
  details     jsonb NOT NULL DEFAULT '{}',
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX security_events_created_idx ON security_events (created_at DESC);

CREATE TABLE app_settings (
  key         varchar(48) PRIMARY KEY,
  value       jsonb NOT NULL,
  updated_by  uuid REFERENCES users (id) ON DELETE SET NULL,
  updated_at  timestamptz NOT NULL DEFAULT now()
);
