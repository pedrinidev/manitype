import type { Queryable } from '../../db/adapter.js';

export interface StatsFilter {
  language?: string;
  mode?: string;
  kind?: string;
  from?: string;
  to?: string;
}

/** Condiciones comunes. Los parámetros $2..$6 siguen siempre este orden. */
const FILTER_SQL = `user_id = $1 AND status = 'valid'
  AND ($2::text IS NULL OR language = $2) AND ($3::text IS NULL OR mode = $3) AND ($4::text IS NULL OR kind = $4)
  AND ($5::timestamptz IS NULL OR created_at >= $5) AND ($6::timestamptz IS NULL OR created_at < $6)`;

const filterParams = (userId: string, f: StatsFilter) => [userId, f.language ?? null, f.mode ?? null, f.kind ?? null, f.from ?? null, f.to ?? null];

export async function summary(q: Queryable, userId: string, f: StatsFilter) {
  const { rows } = await q.query<{
    tests: number;
    avg_wpm: number;
    best_wpm: number;
    avg_accuracy: number;
    best_accuracy: number;
    avg_consistency: number | null;
    keystrokes: number;
    correct_chars: number;
    errors: number;
    practice_ms: number;
  }>(
    `SELECT count(*)::int AS tests,
            coalesce(avg(wpm), 0)::float8 AS avg_wpm, coalesce(max(wpm), 0)::float8 AS best_wpm,
            coalesce(avg(accuracy), 0)::float8 AS avg_accuracy, coalesce(max(accuracy), 0)::float8 AS best_accuracy,
            avg(consistency)::float8 AS avg_consistency,
            coalesce(sum(typed_keystrokes), 0)::bigint AS keystrokes, coalesce(sum(correct_chars), 0)::bigint AS correct_chars,
            coalesce(sum(errors), 0)::bigint AS errors, coalesce(sum(elapsed_ms), 0)::bigint AS practice_ms
       FROM typing_test_results WHERE ${FILTER_SQL}`,
    filterParams(userId, f),
  );
  return rows[0]!;
}

export async function breakdown(q: Queryable, userId: string, f: StatsFilter, column: 'language' | 'mode' | 'kind') {
  const { rows } = await q.query(
    `SELECT ${column} AS key, count(*)::int AS tests, avg(wpm)::float8 AS avg_wpm, max(wpm)::float8 AS best_wpm,
            avg(accuracy)::float8 AS avg_accuracy
       FROM typing_test_results WHERE ${FILTER_SQL}
      GROUP BY ${column} ORDER BY tests DESC`,
    filterParams(userId, f),
  );
  return rows;
}

export async function evolution(q: Queryable, userId: string, f: StatsFilter, granularity: 'day' | 'week' | 'month') {
  const { rows } = await q.query(
    `SELECT to_char(date_trunc($7, created_at AT TIME ZONE 'UTC'), 'YYYY-MM-DD') AS bucket,
            count(*)::int AS tests, avg(wpm)::float8 AS avg_wpm, max(wpm)::float8 AS best_wpm,
            avg(accuracy)::float8 AS avg_accuracy, sum(elapsed_ms)::bigint AS practice_ms
       FROM typing_test_results WHERE ${FILTER_SQL}
      GROUP BY 1 ORDER BY 1`,
    [...filterParams(userId, f), granularity],
  );
  return rows;
}

export async function itemStats(q: Queryable, userId: string, language: string, type: 'key' | 'bigram' | 'word', limit: number) {
  const { rows } = await q.query<{ item: string; attempts: number; errors: number; total_latency_ms: number }>(
    `SELECT item, attempts, errors, total_latency_ms FROM typing_statistics
      WHERE user_id = $1 AND language = $2 AND stat_type = $3
      ORDER BY attempts DESC LIMIT $4`,
    [userId, language, type, limit],
  );
  return rows;
}

export async function recentResults(q: Queryable, userId: string, language: string, limit: number) {
  const { rows } = await q.query<{ wpm: number; accuracy: number; created_at: Date }>(
    `SELECT wpm, accuracy, created_at FROM typing_test_results
      WHERE user_id = $1 AND language = $2 AND status = 'valid' AND kind IN ('test', 'practice', 'challenge', 'race')
        AND elapsed_ms >= 10000
      ORDER BY created_at DESC LIMIT $3`,
    [userId, language, limit],
  );
  return rows;
}
