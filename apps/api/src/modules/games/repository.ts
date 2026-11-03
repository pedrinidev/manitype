import type { Queryable } from '../../db/adapter.js';

export interface GameRow {
  id: number;
  slug: string;
  name: Record<string, string>;
  description: Record<string, string>;
  is_enabled: boolean;
  config: Record<string, unknown>;
}

export async function listGames(q: Queryable, onlyEnabled: boolean): Promise<GameRow[]> {
  const { rows } = await q.query<GameRow>(
    `SELECT id, slug, name, description, is_enabled, config FROM games WHERE ($1::boolean = false OR is_enabled) ORDER BY sort_order, id`,
    [onlyEnabled],
  );
  return rows;
}

export async function findGame(q: Queryable, slug: string): Promise<GameRow | undefined> {
  const { rows } = await q.query<GameRow>('SELECT id, slug, name, description, is_enabled, config FROM games WHERE slug = $1', [slug]);
  return rows[0];
}

export async function bestScore(q: Queryable, gameId: number, userId: string): Promise<number | null> {
  const { rows } = await q.query<{ best: number | null }>(
    `SELECT max(score)::int AS best FROM game_results WHERE game_id = $1 AND user_id = $2 AND status = 'valid'`,
    [gameId, userId],
  );
  return rows[0]?.best ?? null;
}

export async function insertGameResult(
  tx: Queryable,
  r: { gameId: number; userId: string; language: string; score: number; levelReached: number; wpm: number; accuracy: number; durationMs: number; wordsTyped: number; xpAwarded: number },
): Promise<{ id: string; created_at: Date }> {
  const { rows } = await tx.query<{ id: string; created_at: Date }>(
    `INSERT INTO game_results (game_id, user_id, language, score, level_reached, wpm, accuracy, duration_ms, words_typed, xp_awarded)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING id, created_at`,
    [r.gameId, r.userId, r.language, r.score, r.levelReached, r.wpm, r.accuracy, r.durationMs, r.wordsTyped, r.xpAwarded],
  );
  return rows[0]!;
}

export async function gameBoard(q: Queryable, gameId: number, since: Date, limit: number) {
  const { rows } = await q.query(
    `WITH best AS (
       SELECT DISTINCT ON (r.user_id) r.user_id, r.score, r.level_reached, r.wpm, r.created_at
         FROM game_results r WHERE r.game_id = $1 AND r.status = 'valid' AND r.created_at >= $2
        ORDER BY r.user_id, r.score DESC, r.created_at ASC)
     SELECT u.username, CASE WHEN p.visibility = 'public' THEN p.country END AS country, p.xp,
            b.score, b.level_reached, b.wpm::float8 AS wpm, b.created_at AS achieved_at
       FROM best b JOIN users u ON u.id = b.user_id AND u.status = 'active' JOIN user_profiles p ON p.user_id = b.user_id
      ORDER BY b.score DESC, b.created_at ASC LIMIT $3`,
    [gameId, since, limit],
  );
  return rows;
}

export async function userRecords(q: Queryable, userId: string) {
  const { rows } = await q.query<{ slug: string; best: number; plays: number }>(
    `SELECT g.slug, max(r.score)::int AS best, count(*)::int AS plays
       FROM game_results r JOIN games g ON g.id = r.game_id
      WHERE r.user_id = $1 AND r.status = 'valid' GROUP BY g.slug`,
    [userId],
  );
  return rows;
}
