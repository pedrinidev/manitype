import type { AchievementRule, ProgressSnapshot } from '@manitype/core';
import type { Queryable } from '../../db/adapter.js';

export interface ProfileProgressRow {
  xp: number;
  current_streak: number;
  longest_streak: number;
  last_activity_date: string | null;
}

export async function lockProfile(tx: Queryable, userId: string): Promise<ProfileProgressRow> {
  const { rows } = await tx.query<ProfileProgressRow>(
    `SELECT xp, current_streak, longest_streak, last_activity_date FROM user_profiles WHERE user_id = $1 FOR UPDATE`,
    [userId],
  );
  if (!rows[0]) throw new Error('Perfil inexistente');
  return rows[0];
}

export async function saveProgress(
  tx: Queryable,
  userId: string,
  values: { xp: number; currentStreak: number; longestStreak: number; lastActivityDay: string | null },
): Promise<void> {
  await tx.query(
    `UPDATE user_profiles SET xp = $2, current_streak = $3, longest_streak = $4, last_activity_date = $5::date WHERE user_id = $1`,
    [userId, values.xp, values.currentStreak, values.longestStreak, values.lastActivityDay],
  );
}

export async function addXp(tx: Queryable, userId: string, xp: number): Promise<void> {
  await tx.query('UPDATE user_profiles SET xp = xp + $2 WHERE user_id = $1', [userId, xp]);
}

/** Agregados reales del usuario para evaluar logros. */
export async function loadSnapshot(q: Queryable, userId: string): Promise<Omit<ProgressSnapshot, 'level'> & { xp: number }> {
  const { rows } = await q.query<{
    tests_completed: number;
    best_wpm: number;
    best_accuracy: number;
    correct_chars: number;
    practice_ms: number;
    lessons_completed: number;
    games_played: number;
    game_best: Record<string, number> | null;
    challenges_completed: number;
    races_completed: number;
    races_won: number;
    xp: number;
    longest_streak: number;
  }>(
    `SELECT
       (SELECT count(*) FROM typing_test_results WHERE user_id = $1 AND status = 'valid' AND kind IN ('test', 'challenge'))::int AS tests_completed,
       (SELECT coalesce(max(wpm), 0) FROM typing_test_results WHERE user_id = $1 AND status = 'valid' AND elapsed_ms >= 15000 AND kind IN ('test', 'challenge', 'race'))::float8 AS best_wpm,
       (SELECT coalesce(max(accuracy), 0) FROM typing_test_results WHERE user_id = $1 AND status = 'valid' AND typed_keystrokes >= 100)::float8 AS best_accuracy,
       (SELECT coalesce(sum(correct_chars), 0) FROM typing_test_results WHERE user_id = $1 AND status = 'valid')::bigint AS correct_chars,
       (SELECT coalesce(sum(elapsed_ms), 0) FROM typing_test_results WHERE user_id = $1 AND status = 'valid')::bigint
         + (SELECT coalesce(sum(duration_ms), 0) FROM game_results WHERE user_id = $1 AND status = 'valid')::bigint AS practice_ms,
       (SELECT count(*) FROM lesson_progress WHERE user_id = $1 AND status = 'completed')::int AS lessons_completed,
       (SELECT count(*) FROM game_results WHERE user_id = $1 AND status = 'valid')::int AS games_played,
       (SELECT jsonb_object_agg(slug, best) FROM (
          SELECT g.slug, max(r.score) AS best FROM game_results r JOIN games g ON g.id = r.game_id
           WHERE r.user_id = $1 AND r.status = 'valid' GROUP BY g.slug) b) AS game_best,
       (SELECT count(*) FROM challenge_results WHERE user_id = $1 AND completed)::int AS challenges_completed,
       (SELECT count(*) FROM race_participants WHERE user_id = $1 AND finished_at IS NOT NULL)::int AS races_completed,
       (SELECT count(*) FROM race_participants WHERE user_id = $1 AND position = 1)::int AS races_won,
       p.xp, p.longest_streak
     FROM user_profiles p WHERE p.user_id = $1`,
    [userId],
  );
  const r = rows[0];
  if (!r) throw new Error('Perfil inexistente');
  return {
    testsCompleted: r.tests_completed,
    bestWpm: r.best_wpm,
    bestAccuracy: r.best_accuracy,
    longestStreak: r.longest_streak,
    wordsTyped: Math.floor(r.correct_chars / 5),
    lessonsCompleted: r.lessons_completed,
    gamesPlayed: r.games_played,
    gameBest: r.game_best ?? {},
    challengesCompleted: r.challenges_completed,
    racesCompleted: r.races_completed,
    racesWon: r.races_won,
    practiceSeconds: Math.floor(r.practice_ms / 1000),
    xp: r.xp,
  };
}

export interface AchievementRow {
  id: number;
  code: string;
  category: string;
  name: Record<string, string>;
  description: Record<string, string>;
  icon: string;
  rule: AchievementRule;
  xp_reward: number;
  reward_theme: string | null;
  sort_order: number;
}

export async function lockedAchievements(q: Queryable, userId: string): Promise<AchievementRow[]> {
  const { rows } = await q.query<AchievementRow>(
    `SELECT a.id, a.code, a.category, a.name, a.description, a.icon, a.rule, a.xp_reward, a.reward_theme, a.sort_order
       FROM achievements a
      WHERE a.is_active AND NOT EXISTS (SELECT 1 FROM user_achievements ua WHERE ua.user_id = $1 AND ua.achievement_id = a.id)
      ORDER BY a.sort_order, a.id`,
    [userId],
  );
  return rows;
}

export async function unlock(tx: Queryable, userId: string, achievementId: number): Promise<boolean> {
  const { rowCount } = await tx.query(
    'INSERT INTO user_achievements (user_id, achievement_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
    [userId, achievementId],
  );
  return rowCount > 0;
}

export async function catalog(q: Queryable, userId: string | null) {
  const { rows } = await q.query<AchievementRow & { unlocked_at: Date | null }>(
    `SELECT a.id, a.code, a.category, a.name, a.description, a.icon, a.rule, a.xp_reward, a.reward_theme, a.sort_order,
            ua.unlocked_at
       FROM achievements a
       LEFT JOIN user_achievements ua ON ua.achievement_id = a.id AND ua.user_id = $1
      WHERE a.is_active OR ua.unlocked_at IS NOT NULL -- los logros retirados siguen visibles para quien los ganó
      ORDER BY a.sort_order, a.id`,
    [userId],
  );
  return rows;
}

export async function unlockedCodes(q: Queryable, userId: string): Promise<Set<string>> {
  const { rows } = await q.query<{ code: string }>(
    `SELECT a.code FROM user_achievements ua JOIN achievements a ON a.id = ua.achievement_id WHERE ua.user_id = $1`,
    [userId],
  );
  return new Set(rows.map((r) => r.code));
}
