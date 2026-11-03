/**
 * Certificados de mecanografía con código verificable.
 * Requisitos: prueba clasificatoria válida de ≥ 60 s que alcance una categoría
 * (core: CERTIFICATE_RULES). No constituyen acreditaciones oficiales o académicas.
 */
import { CERTIFICATE_MIN_DURATION, certificateCategory } from '@manitype/core';
import type { Db } from '../../db/adapter.js';
import { readableCode } from '../../lib/crypto.js';
import { conflict, notFound, unprocessable } from '../../lib/errors.js';
import * as repo from './repository.js';

function present(c: repo.CertificateRow) {
  return {
    code: c.code,
    holderName: c.holder_name,
    wpm: c.wpm,
    accuracy: c.accuracy,
    language: c.language,
    durationSeconds: c.duration_seconds,
    category: c.category,
    issuedAt: c.issued_at,
    revoked: c.revoked_at !== null,
    revokeReason: c.revoke_reason,
  };
}

export class CertificatesService {
  constructor(private readonly db: Db) {}

  async mine(userId: string) {
    const [certificates, results] = await Promise.all([
      repo.listForUser(this.db, userId),
      repo.eligibleResults(this.db, userId, CERTIFICATE_MIN_DURATION, 20),
    ]);
    return {
      certificates: certificates.map(present),
      eligible: results
        .map((r) => ({ ...r, category: certificateCategory(r.wpm, r.accuracy) }))
        .filter((r) => r.category !== null && !r.certified)
        .map((r) => ({ resultId: r.id, wpm: r.wpm, accuracy: r.accuracy, language: r.language, durationSeconds: r.duration_seconds, category: r.category, createdAt: r.created_at })),
    };
  }

  async issue(userId: string, resultId: string) {
    const result = await repo.findOwnResult(this.db, userId, resultId);
    if (!result) throw notFound('result_not_found');
    if (result.duration_seconds < CERTIFICATE_MIN_DURATION) throw unprocessable('certificate_requirements_not_met');
    const category = certificateCategory(result.wpm, result.accuracy);
    if (!category) throw unprocessable('certificate_requirements_not_met');
    const { rows } = await this.db.query<{ display_name: string }>('SELECT display_name FROM user_profiles WHERE user_id = $1', [userId]);
    try {
      const certificate = await repo.insertCertificate(this.db, {
        code: readableCode('MT'),
        userId,
        resultId,
        holderName: rows[0]?.display_name ?? '',
        wpm: result.wpm,
        accuracy: result.accuracy,
        language: result.language,
        durationSeconds: result.duration_seconds,
        category,
      });
      return present(certificate);
    } catch (error) {
      if (error instanceof Error && /certificates_user_id_result_id_key/.test(error.message)) throw conflict('certificate_already_issued');
      throw error;
    }
  }

  /** Verificación pública por código. */
  async verify(code: string) {
    const certificate = await repo.findByCode(this.db, code.toUpperCase());
    if (!certificate) throw notFound('certificate_not_found');
    return present(certificate);
  }
}
