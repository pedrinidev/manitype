import type { ReplayStats, TestMetrics } from '@manitype/core';
import { json, type Queryable } from '../../db/adapter.js';
import type { ResultsFilter } from './schemas.js';

export interface TestRow {
  id: string;
  user_id: string;
  kind: 'test' | 'practice' | 'lesson' | 'challenge' | 'race';
  mode: string;
  language: string;
  layout: string;
  duration_seconds: number | null;
  word_count: number | null;
  target_text: string;
  exercise_id: number | null;
  challenge_id: string | null;
  race_id: string | null;
  stop_on_error: boolean;
  is_ranked: boolean;
  status: string;
  issued_at: Date;
  expires_at: Date;
}

export interface NewTest {
  userId: string;
  kind: TestRow['kind'];
  mode: string;
  language: string;
  layout: string;
  durationSeconds: number | null;
  wordCount: number | null;
  seed: number;
  targetText: string;
  textId: number | null;
  lessonId: number | null;
  exerciseId: number | null;
  challengeId: string | null;
  raceId: string | null;
  stopOnError: boolean;
  isRanked: boolean;
  /** Validez de la sesión en segundos. */
  ttlSeconds: number;
  issuedAt?: Date;
}

export async function insertTest(q: Queryable, t: NewTest): Promise<{ id: string; issued_at: Date }> {
  const { rows } = await q.query<{ id: string; issued_at: Date }>(
    `INSERT INTO typing_tests (user_id, kind, mode, language, layout, duration_seconds, word_count, seed, target_text,
                               text_id, lesson_id, exercise_id, challenge_id, race_id, stop_on_error, is_ranked, issued_at, expires_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16,
             coalesce($17::timestamptz, now()), coalesce($17::timestamptz, now()) + make_interval(secs => $18))
     RETURNING id, issued_at`,
    [
      t.userId, t.kind, t.mode, t.language, t.layout, t.durationSeconds, t.wordCount, t.seed, t.targetText, t.textId,
      t.lessonId, t.exerciseId, t.challengeId, t.raceId, t.stopOnError, t.isRanked, t.issuedAt ?? null, t.ttlSeconds,
    ],
  );
  return rows[0]!;
}

export async function lockTest(tx: Queryable, id: string, userId: string): Promise<TestRow | undefined> {
  const { rows } = await tx.query<TestRow>(
    `SELECT id, user_id, kind, mode, language, layout, duration_seconds, word_count, target_text, exercise_id, challenge_id,
            race_id, stop_on_error, is_ranked, status, issued_at, expires_at
       FROM typing_tests WHERE id = $1 AND user_id = $2 FOR UPDATE`,
    [id, userId],
  );
  return rows[0];
}

export async function setTestStatus(q: Queryable, id: string, status: 'completed' | 'rejected' | 'expired'): Promise<void> {
  await q.query('UPDATE typing_tests SET status = $2 WHERE id = $1', [id, status]);
}

export async function deleteExpiredTests(q: Queryable): Promise<number> {
  return (await q.query(`DELETE FROM typing_tests WHERE status = 'issued' AND expires_at < now() - interval '1 day'`)).rowCount;
}

export interface NewResult {
  test: TestRow;
  metrics: TestMetrics;
  status: 'valid' | 'flagged';
  flags: string[];
  isRanked: boolean;
  xpAwarded: number;
  keystrokeLog: unknown[] | null;
}

export async function insertResult(tx: Queryable, r: NewResult): Promise<{ id: string; created_at: Date }> {
  const m = r.metrics;
  const { rows } = await tx.query<{ id: string; created_at: Date }>(
    `INSERT INTO typing_test_results (test_id, user_id, language, kind, mode, duration_seconds, wpm, raw_wpm, cpm, raw_cpm,
       accuracy, consistency, correct_chars, uncorrected_errors, typed_keystrokes, errors, backspaces, corrections,
       elapsed_ms, score, xp_awarded, is_ranked, status, flags, keystroke_log)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24::jsonb, $25::jsonb)
     RETURNING id, created_at`,
    [
      r.test.id, r.test.user_id, r.test.language, r.test.kind, r.test.mode, r.test.duration_seconds, m.wpm, m.rawWpm, m.cpm,
      m.rawCpm, m.accuracy, m.consistency, m.correctChars, m.uncorrectedErrors, m.typedKeystrokes, m.errors, m.backspaces,
      m.corrections, m.elapsedMs, m.score, r.xpAwarded, r.isRanked, r.status, json(r.flags),
      r.keystrokeLog ? json(r.keystrokeLog) : null,
    ],
  );
  return rows[0]!;
}

/** Acumula estadísticas por tecla/bigrama/palabra en una sola sentencia por tipo. */
export async function upsertStatistics(tx: Queryable, userId: string, language: string, stats: ReplayStats): Promise<void> {
  const groups: ['key' | 'bigram' | 'word', Map<string, { attempts: number; errors: number; totalLatencyMs?: number }>][] = [
    ['key', stats.keys],
    ['bigram', stats.bigrams],
    ['word', stats.words],
  ];
  for (const [type, map] of groups) {
    if (map.size === 0) continue;
    const items: string[] = [];
    const attempts: number[] = [];
    const errors: number[] = [];
    const latency: number[] = [];
    for (const [item, stat] of map) {
      if (item.length === 0 || item.length > 32) continue;
      items.push(item);
      attempts.push(stat.attempts);
      errors.push(stat.errors);
      latency.push(Math.round(stat.totalLatencyMs ?? 0));
    }
    if (items.length === 0) continue;
    await tx.query(
      `INSERT INTO typing_statistics (user_id, language, stat_type, item, attempts, errors, total_latency_ms)
       SELECT $1, $2, $3, t.item, t.attempts, t.errors, t.latency
         FROM unnest($4::text[], $5::int[], $6::int[], $7::bigint[]) AS t(item, attempts, errors, latency)
       ON CONFLICT (user_id, language, stat_type, item) DO UPDATE SET
         attempts = typing_statistics.attempts + EXCLUDED.attempts,
         errors = typing_statistics.errors + EXCLUDED.errors,
         total_latency_ms = typing_statistics.total_latency_ms + EXCLUDED.total_latency_ms,
         updated_at = now()`,
      [userId, language, type, items, attempts, errors, latency],
    );
  }
}

export async function findRecord(tx: Queryable, userId: string, language: string, mode: string, category: string) {
  const { rows } = await tx.query<{ wpm: number; accuracy: number }>(
    `SELECT wpm, accuracy FROM personal_records WHERE user_id = $1 AND language = $2 AND mode = $3 AND category = $4 FOR UPDATE`,
    [userId, language, mode, category],
  );
  return rows[0];
}

export async function saveRecord(
  tx: Queryable,
  v: { userId: string; language: string; mode: string; category: string; resultId: string; wpm: number; accuracy: number },
): Promise<void> {
  await tx.query(
    `INSERT INTO personal_records (user_id, language, mode, category, result_id, wpm, accuracy, achieved_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, now())
     ON CONFLICT (user_id, language, mode, category) DO UPDATE SET
       result_id = EXCLUDED.result_id, wpm = EXCLUDED.wpm, accuracy = EXCLUDED.accuracy, achieved_at = now()`,
    [v.userId, v.language, v.mode, v.category, v.resultId, v.wpm, v.accuracy],
  );
}

export async function listResults(q: Queryable, userId: string, f: ResultsFilter) {
  const { rows } = await q.query(
    `SELECT id, language, kind, mode, duration_seconds, wpm, raw_wpm, cpm, accuracy, consistency, correct_chars, errors,
            uncorrected_errors, elapsed_ms, score, xp_awarded, is_ranked, status, created_at
       FROM typing_test_results
      WHERE user_id = $1 AND ($2::text IS NULL OR kind = $2) AND ($3::text IS NULL OR mode = $3) AND ($4::text IS NULL OR language = $4)
      ORDER BY created_at DESC LIMIT $5 OFFSET $6`,
    [userId, f.kind ?? null, f.mode ?? null, f.language ?? null, f.limit, f.offset],
  );
  return rows;
}
