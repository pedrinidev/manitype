import type { Queryable } from '../../db/adapter.js';
import type { UpdateProfileInput, UpdateSettingsInput } from './schemas.js';

const PROFILE_COLUMNS: Record<keyof UpdateProfileInput, string> = {
  displayName: 'display_name',
  avatar: 'avatar',
  avatarColor: 'avatar_color',
  country: 'country',
  bio: 'bio',
  visibility: 'visibility',
  showStats: 'show_stats',
};

const SETTINGS_COLUMNS: Record<keyof UpdateSettingsInput, string> = {
  uiLanguage: 'ui_language',
  exerciseLanguage: 'exercise_language',
  keyboardLayout: 'keyboard_layout',
  theme: 'theme',
  accentColor: 'accent_color',
  fontSize: 'font_size',
  caretStyle: 'caret_style',
  stopOnError: 'stop_on_error',
  showKeyboard: 'show_keyboard',
  soundEnabled: 'sound_enabled',
  testMode: 'test_mode',
  testDuration: 'test_duration',
};

/** UPDATE parcial con columnas de una lista blanca (nunca nombres procedentes del usuario). */
async function partialUpdate(
  q: Queryable,
  table: string,
  columns: Record<string, string>,
  userId: string,
  values: Record<string, unknown>,
): Promise<void> {
  const sets: string[] = [];
  const params: unknown[] = [userId];
  for (const [key, value] of Object.entries(values)) {
    const column = columns[key];
    if (!column || value === undefined) continue;
    params.push(value);
    sets.push(`${column} = $${params.length}`);
  }
  if (sets.length === 0) return;
  await q.query(`UPDATE ${table} SET ${sets.join(', ')} WHERE user_id = $1`, params);
}

export const updateProfile = (q: Queryable, userId: string, input: UpdateProfileInput) =>
  partialUpdate(q, 'user_profiles', PROFILE_COLUMNS, userId, input);

export const updateSettings = (q: Queryable, userId: string, input: UpdateSettingsInput) =>
  partialUpdate(q, 'user_settings', SETTINGS_COLUMNS, userId, input);

export interface PublicProfileRow {
  id: string;
  username: string;
  created_at: Date;
  status: string;
  display_name: string;
  avatar: string;
  avatar_color: string;
  country: string | null;
  bio: string;
  visibility: 'public' | 'private';
  show_stats: boolean;
  xp: number;
  current_streak: number;
  longest_streak: number;
  last_activity_date: string | null;
}

export async function findPublicProfile(q: Queryable, username: string): Promise<PublicProfileRow | undefined> {
  const { rows } = await q.query<PublicProfileRow>(
    `SELECT u.id, u.username, u.created_at, u.status, p.display_name, p.avatar, p.avatar_color, p.country, p.bio,
            p.visibility, p.show_stats, p.xp, p.current_streak, p.longest_streak, p.last_activity_date
       FROM users u JOIN user_profiles p ON p.user_id = u.id
      WHERE lower(u.username) = lower($1)`,
    [username],
  );
  return rows[0];
}

export async function publicStats(q: Queryable, userId: string) {
  const { rows } = await q.query<{ tests: number; avg_wpm: number; best_wpm: number; avg_accuracy: number; practice_ms: number }>(
    `SELECT count(*)::int AS tests, coalesce(avg(wpm), 0)::float8 AS avg_wpm, coalesce(max(wpm), 0)::float8 AS best_wpm,
            coalesce(avg(accuracy), 0)::float8 AS avg_accuracy, coalesce(sum(elapsed_ms), 0)::bigint AS practice_ms
       FROM typing_test_results WHERE user_id = $1 AND status = 'valid' AND kind IN ('test', 'challenge', 'race')`,
    [userId],
  );
  return rows[0]!;
}

export async function personalRecords(q: Queryable, userId: string) {
  const { rows } = await q.query(
    `SELECT language, mode, category, wpm, accuracy, achieved_at FROM personal_records
      WHERE user_id = $1 ORDER BY language, mode, category`,
    [userId],
  );
  return rows;
}

export async function unlockedAchievements(q: Queryable, userId: string) {
  const { rows } = await q.query(
    `SELECT a.code, a.name, a.description, a.icon, ua.unlocked_at
       FROM user_achievements ua JOIN achievements a ON a.id = ua.achievement_id
      WHERE ua.user_id = $1 ORDER BY ua.unlocked_at DESC`,
    [userId],
  );
  return rows;
}
