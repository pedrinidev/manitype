import type { Queryable } from '../../db/adapter.js';

export async function insertRace(
  tx: Queryable,
  r: { code: string; language: string; text: string; isPrivate: boolean; createdBy: string | null; startedAt: Date },
): Promise<string> {
  const { rows } = await tx.query<{ id: string }>(
    `INSERT INTO races (code, language, target_text, status, is_private, created_by, started_at)
     VALUES ($1, $2, $3, 'running', $4, $5, $6) RETURNING id`,
    [r.code, r.language, r.text, r.isPrivate, r.createdBy, r.startedAt],
  );
  return rows[0]!.id;
}

export async function insertParticipant(tx: Queryable, raceId: string, userId: string): Promise<void> {
  await tx.query('INSERT INTO race_participants (race_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [raceId, userId]);
}

export async function markFinished(tx: Queryable, raceId: string, userId: string, position: number): Promise<void> {
  await tx.query('UPDATE race_participants SET finished_at = now(), position = $3 WHERE race_id = $1 AND user_id = $2', [raceId, userId, position]);
}

export async function saveParticipantResult(tx: Queryable, raceId: string, userId: string, r: { wpm: number; accuracy: number; resultId: string }): Promise<void> {
  await tx.query('UPDATE race_participants SET wpm = $3, accuracy = $4, result_id = $5 WHERE race_id = $1 AND user_id = $2', [
    raceId,
    userId,
    r.wpm,
    r.accuracy,
    r.resultId,
  ]);
}

export async function closeRace(q: Queryable, raceId: string, status: 'finished' | 'cancelled'): Promise<void> {
  await q.query('UPDATE races SET status = $2, finished_at = now() WHERE id = $1', [raceId, status]);
}

export async function recentRaces(q: Queryable, userId: string, limit: number) {
  const { rows } = await q.query(
    `SELECT r.id, r.code, r.language, r.started_at, rp.position, rp.wpm, rp.accuracy,
            (SELECT count(*) FROM race_participants x WHERE x.race_id = r.id)::int AS participants
       FROM race_participants rp JOIN races r ON r.id = rp.race_id
      WHERE rp.user_id = $1 AND r.status = 'finished'
      ORDER BY r.started_at DESC LIMIT $2`,
    [userId, limit],
  );
  return rows;
}
