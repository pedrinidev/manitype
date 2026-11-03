import type { Queryable } from '../../db/adapter.js';

export interface CertificateRow {
  id: string;
  code: string;
  holder_name: string;
  wpm: number;
  accuracy: number;
  language: string;
  duration_seconds: number;
  category: string;
  issued_at: Date;
  revoked_at: Date | null;
  revoke_reason: string | null;
}

const COLUMNS = 'id, code, holder_name, wpm, accuracy, language, duration_seconds, category, issued_at, revoked_at, revoke_reason';

export async function listForUser(q: Queryable, userId: string): Promise<CertificateRow[]> {
  const { rows } = await q.query<CertificateRow>(`SELECT ${COLUMNS} FROM certificates WHERE user_id = $1 ORDER BY issued_at DESC`, [userId]);
  return rows;
}

export async function findByCode(q: Queryable, code: string): Promise<CertificateRow | undefined> {
  const { rows } = await q.query<CertificateRow>(`SELECT ${COLUMNS} FROM certificates WHERE code = $1`, [code]);
  return rows[0];
}

export interface EligibleResultRow {
  id: string;
  wpm: number;
  accuracy: number;
  language: string;
  duration_seconds: number;
  created_at: Date;
  certified: boolean;
}

/** Resultados válidos de pruebas clasificatorias de al menos `minDuration` segundos. */
export async function eligibleResults(q: Queryable, userId: string, minDuration: number, limit: number): Promise<EligibleResultRow[]> {
  const { rows } = await q.query<EligibleResultRow>(
    `SELECT r.id, r.wpm, r.accuracy, r.language, r.duration_seconds, r.created_at,
            EXISTS (SELECT 1 FROM certificates c WHERE c.result_id = r.id AND c.revoked_at IS NULL) AS certified
       FROM typing_test_results r
      WHERE r.user_id = $1 AND r.status = 'valid' AND r.is_ranked AND r.duration_seconds >= $2
      ORDER BY r.wpm DESC, r.created_at DESC LIMIT $3`,
    [userId, minDuration, limit],
  );
  return rows;
}

export async function findOwnResult(q: Queryable, userId: string, resultId: string): Promise<EligibleResultRow | undefined> {
  const { rows } = await q.query<EligibleResultRow & { status: string; is_ranked: boolean }>(
    `SELECT r.id, r.wpm, r.accuracy, r.language, r.duration_seconds, r.created_at, r.status, r.is_ranked, false AS certified
       FROM typing_test_results r WHERE r.id = $1 AND r.user_id = $2`,
    [resultId, userId],
  );
  const row = rows[0];
  return row && row.status === 'valid' && row.is_ranked ? row : undefined;
}

export async function insertCertificate(
  q: Queryable,
  c: { code: string; userId: string; resultId: string; holderName: string; wpm: number; accuracy: number; language: string; durationSeconds: number; category: string },
): Promise<CertificateRow> {
  const { rows } = await q.query<CertificateRow>(
    `INSERT INTO certificates (code, user_id, result_id, holder_name, wpm, accuracy, language, duration_seconds, category)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING ${COLUMNS}`,
    [c.code, c.userId, c.resultId, c.holderName, c.wpm, c.accuracy, c.language, c.durationSeconds, c.category],
  );
  return rows[0]!;
}

export async function revoke(q: Queryable, id: string, reason: string): Promise<boolean> {
  return (await q.query('UPDATE certificates SET revoked_at = now(), revoke_reason = $2 WHERE id = $1 AND revoked_at IS NULL', [id, reason])).rowCount > 0;
}
