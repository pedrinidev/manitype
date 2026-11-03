import type { Queryable } from '../../db/adapter.js';

export interface ChallengeRow {
  id: string;
  period: 'daily' | 'weekly' | 'monthly';
  language: string;
  title: string;
  mode: string;
  duration_seconds: number;
  seed: number;
  target_text: string;
  goal_wpm: number;
  goal_accuracy: number;
  xp_reward: number;
  starts_at: Date;
  ends_at: Date;
}

const COLUMNS = `id, period, language, title, mode, duration_seconds, seed, target_text, goal_wpm, goal_accuracy, xp_reward, starts_at, ends_at`;

export async function findChallenge(q: Queryable, id: string): Promise<ChallengeRow | undefined> {
  const { rows } = await q.query<ChallengeRow>(`SELECT ${COLUMNS} FROM challenges WHERE id = $1`, [id]);
  return rows[0];
}

export async function activeChallenges(q: Queryable, language: string): Promise<ChallengeRow[]> {
  const { rows } = await q.query<ChallengeRow>(
    `SELECT ${COLUMNS} FROM challenges WHERE language = $1 AND starts_at <= now() AND ends_at > now()
      ORDER BY CASE period WHEN 'daily' THEN 1 WHEN 'weekly' THEN 2 ELSE 3 END, starts_at DESC`,
    [language],
  );
  return rows;
}

export async function insertChallengeIfMissing(
  q: Queryable,
  c: Omit<ChallengeRow, 'id'>,
): Promise<void> {
  await q.query(
    `INSERT INTO challenges (period, language, title, mode, duration_seconds, seed, target_text, goal_wpm, goal_accuracy, xp_reward, starts_at, ends_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
     ON CONFLICT (period, language, starts_at) DO NOTHING`,
    [c.period, c.language, c.title, c.mode, c.duration_seconds, c.seed, c.target_text, c.goal_wpm, c.goal_accuracy, c.xp_reward, c.starts_at, c.ends_at],
  );
}

export interface ChallengeResultRow {
  attempts: number;
  best_score: number;
  best_wpm: number;
  best_accuracy: number;
  completed: boolean;
}

export async function lockResult(tx: Queryable, challengeId: string, userId: string): Promise<ChallengeResultRow | undefined> {
  const { rows } = await tx.query<ChallengeResultRow>(
    `SELECT attempts, best_score, best_wpm, best_accuracy, completed FROM challenge_results
      WHERE challenge_id = $1 AND user_id = $2 FOR UPDATE`,
    [challengeId, userId],
  );
  return rows[0];
}

export async function saveResult(
  tx: Queryable,
  v: { challengeId: string; userId: string; resultId: string | null; wpm: number; accuracy: number; score: number; attempts: number; completed: boolean },
): Promise<void> {
  await tx.query(
    `INSERT INTO challenge_results (challenge_id, user_id, best_result_id, best_wpm, best_accuracy, best_score, attempts, completed, completed_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, CASE WHEN $8 THEN now() END)
     ON CONFLICT (challenge_id, user_id) DO UPDATE SET
       best_result_id = coalesce(EXCLUDED.best_result_id, challenge_results.best_result_id), best_wpm = EXCLUDED.best_wpm, best_accuracy = EXCLUDED.best_accuracy,
       best_score = EXCLUDED.best_score, attempts = EXCLUDED.attempts, completed = EXCLUDED.completed,
       completed_at = coalesce(challenge_results.completed_at, EXCLUDED.completed_at)`,
    [v.challengeId, v.userId, v.resultId, v.wpm, v.accuracy, v.score, v.attempts, v.completed],
  );
}

export async function incrementAttempts(tx: Queryable, challengeId: string, userId: string): Promise<void> {
  await tx.query(
    `INSERT INTO challenge_results (challenge_id, user_id, attempts) VALUES ($1, $2, 1)
     ON CONFLICT (challenge_id, user_id) DO UPDATE SET attempts = challenge_results.attempts + 1`,
    [challengeId, userId],
  );
}

export async function challengeBoard(q: Queryable, challengeId: string, limit: number) {
  const { rows } = await q.query(
    `SELECT u.username, CASE WHEN p.visibility = 'public' THEN p.country END AS country, p.xp,
            r.best_score, r.best_wpm, r.best_accuracy, r.completed, r.attempts
       FROM challenge_results r
       JOIN users u ON u.id = r.user_id AND u.status = 'active'
       JOIN user_profiles p ON p.user_id = r.user_id
      WHERE r.challenge_id = $1 AND r.best_score > 0
      ORDER BY r.best_score DESC, r.best_wpm DESC, r.updated_at ASC
      LIMIT $2`,
    [challengeId, limit],
  );
  return rows;
}

export async function participantCount(q: Queryable, challengeId: string): Promise<number> {
  const { rows } = await q.query<{ n: number }>('SELECT count(*)::int AS n FROM challenge_results WHERE challenge_id = $1', [challengeId]);
  return rows[0]?.n ?? 0;
}

export async function userResult(q: Queryable, challengeId: string, userId: string) {
  const { rows } = await q.query(
    `SELECT best_score, best_wpm, best_accuracy, attempts, completed, completed_at FROM challenge_results
      WHERE challenge_id = $1 AND user_id = $2`,
    [challengeId, userId],
  );
  return rows[0] ?? null;
}
