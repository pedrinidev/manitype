import { json, type Queryable } from '../../db/adapter.js';

export type BoardType = 'speed' | 'accuracy' | 'score' | 'xp';
export type BoardPeriod = 'all' | 'weekly' | 'monthly';

export interface BoardEntry {
  rank: number;
  username: string;
  country: string | null;
  xp: number;
  profilePublic: boolean;
  value: number;
  wpm: number | null;
  accuracy: number | null;
  tests: number | null;
  achievedAt: string | null;
}

/** Datos públicos del usuario: nunca email ni datos de cuenta. */
const PUBLIC_USER = `u.username, CASE WHEN p.visibility = 'public' THEN p.country END AS country, p.xp,
  (p.visibility = 'public') AS profile_public`;

interface RawEntry {
  username: string;
  country: string | null;
  xp: number;
  profile_public: boolean;
  value: number;
  wpm: number | null;
  accuracy: number | null;
  tests: number | null;
  achieved_at: Date | null;
}

function toEntries(rows: RawEntry[]): BoardEntry[] {
  return rows.map((r, i) => ({
    rank: i + 1,
    username: r.username,
    country: r.country,
    xp: r.xp,
    profilePublic: r.profile_public,
    value: r.value,
    wpm: r.wpm,
    accuracy: r.accuracy,
    tests: r.tests,
    achievedAt: r.achieved_at ? new Date(r.achieved_at).toISOString() : null,
  }));
}

export const MIN_TESTS_FOR_ACCURACY = 5;

export async function computeBoard(
  q: Queryable,
  type: BoardType,
  language: string,
  duration: number,
  since: Date,
  limit: number,
): Promise<BoardEntry[]> {
  const ranked = `r.is_ranked AND r.status = 'valid' AND r.language = $1 AND r.duration_seconds = $2 AND r.created_at >= $3`;
  let sql: string;
  let params: unknown[] = [language, duration, since, limit];
  switch (type) {
    case 'speed':
      sql = `WITH best AS (
               SELECT DISTINCT ON (r.user_id) r.user_id, r.wpm, r.accuracy, r.created_at
                 FROM typing_test_results r WHERE ${ranked}
                ORDER BY r.user_id, r.wpm DESC, r.created_at ASC)
             SELECT ${PUBLIC_USER}, b.wpm::float8 AS value, b.wpm::float8 AS wpm, b.accuracy::float8 AS accuracy,
                    NULL::int AS tests, b.created_at AS achieved_at
               FROM best b JOIN users u ON u.id = b.user_id AND u.status = 'active' JOIN user_profiles p ON p.user_id = b.user_id
              ORDER BY b.wpm DESC, b.created_at ASC LIMIT $4`;
      break;
    case 'accuracy':
      sql = `WITH agg AS (
               SELECT r.user_id, avg(r.accuracy) AS accuracy, avg(r.wpm) AS wpm, count(*)::int AS tests, max(r.created_at) AS achieved_at
                 FROM typing_test_results r WHERE ${ranked}
                GROUP BY r.user_id HAVING count(*) >= ${MIN_TESTS_FOR_ACCURACY})
             SELECT ${PUBLIC_USER}, round(a.accuracy, 2)::float8 AS value, round(a.wpm, 2)::float8 AS wpm,
                    round(a.accuracy, 2)::float8 AS accuracy, a.tests, a.achieved_at
               FROM agg a JOIN users u ON u.id = a.user_id AND u.status = 'active' JOIN user_profiles p ON p.user_id = a.user_id
              ORDER BY a.accuracy DESC, a.wpm DESC LIMIT $4`;
      break;
    case 'score':
      sql = `WITH agg AS (
               SELECT r.user_id, sum(r.score) AS score, avg(r.wpm) AS wpm, avg(r.accuracy) AS accuracy, count(*)::int AS tests,
                      max(r.created_at) AS achieved_at
                 FROM typing_test_results r WHERE ${ranked}
                GROUP BY r.user_id)
             SELECT ${PUBLIC_USER}, a.score::float8 AS value, round(a.wpm, 2)::float8 AS wpm, round(a.accuracy, 2)::float8 AS accuracy,
                    a.tests, a.achieved_at
               FROM agg a JOIN users u ON u.id = a.user_id AND u.status = 'active' JOIN user_profiles p ON p.user_id = a.user_id
              ORDER BY a.score DESC, a.wpm DESC LIMIT $4`;
      break;
    case 'xp':
      params = [limit];
      sql = `SELECT ${PUBLIC_USER}, p.xp::float8 AS value, NULL::float8 AS wpm, NULL::float8 AS accuracy, NULL::int AS tests,
                    NULL::timestamptz AS achieved_at
               FROM user_profiles p JOIN users u ON u.id = p.user_id AND u.status = 'active'
              WHERE p.xp > 0 ORDER BY p.xp DESC, u.created_at ASC LIMIT $1`;
      break;
  }
  const { rows } = await q.query<RawEntry>(sql, params);
  return toEntries(rows);
}

export interface SnapshotKey {
  type: BoardType;
  language: string;
  duration: number;
  period: BoardPeriod;
  periodStart: string;
}

export async function readSnapshot(q: Queryable, key: SnapshotKey): Promise<{ entries: BoardEntry[]; computed_at: Date } | undefined> {
  const { rows } = await q.query<{ entries: BoardEntry[]; computed_at: Date }>(
    `SELECT entries, computed_at FROM leaderboards
      WHERE board_type = $1 AND language = $2 AND duration_seconds = $3 AND period = $4 AND period_start = $5::date`,
    [key.type, key.language, key.duration, key.period, key.periodStart],
  );
  return rows[0];
}

export async function writeSnapshot(q: Queryable, key: SnapshotKey, entries: BoardEntry[]): Promise<Date> {
  const { rows } = await q.query<{ computed_at: Date }>(
    `INSERT INTO leaderboards (board_type, language, duration_seconds, period, period_start, entries, computed_at)
     VALUES ($1, $2, $3, $4, $5::date, $6::jsonb, now())
     ON CONFLICT (board_type, language, duration_seconds, period, period_start)
     DO UPDATE SET entries = EXCLUDED.entries, computed_at = now()
     RETURNING computed_at`,
    [key.type, key.language, key.duration, key.period, key.periodStart, json(entries)],
  );
  return rows[0]!.computed_at;
}
