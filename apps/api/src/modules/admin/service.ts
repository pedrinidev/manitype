/**
 * Administración: usuarios, moderación de resultados, certificados, ajustes y
 * auditoría. Los administradores nunca reciben contraseñas ni emails completos.
 */
import type { Role } from '@manitype/core';
import type { Db } from '../../db/adapter.js';
import { badRequest, forbidden, notFound } from '../../lib/errors.js';
import { hasRole, type AuthUser } from '../../plugins/session.js';
import { insertAudit, listAudit, listSecurityEvents } from '../audit/repository.js';
import { revoke } from '../certificates/repository.js';
import { isSettingKey, type PlatformService } from '../platform/service.js';
import * as crud from './crud.js';
import { RESOURCES, type ResourceDef } from './resources.js';

/** j***@dominio.com — suficiente para identificar sin exponer el email completo. */
export function maskEmail(email: string): string {
  const [local = '', domain = ''] = email.split('@');
  return `${local.slice(0, 1)}***@${domain}`;
}

export class AdminService {
  constructor(
    private readonly db: Db,
    private readonly platform: PlatformService,
  ) {}

  resource(name: string, actor: AuthUser): ResourceDef {
    const def = RESOURCES[name];
    if (!def) throw notFound('unknown_resource');
    if (!hasRole(actor.role, def.minRole)) throw forbidden('insufficient_role');
    return def;
  }

  list(def: ResourceDef, options: crud.ListOptions) {
    return crud.listRows(this.db, def, options);
  }

  get(def: ResourceDef, id: string) {
    return crud.getRow(this.db, def, id);
  }

  async create(def: ResourceDef, body: unknown, actor: AuthUser) {
    if (!def.allowCreate) throw forbidden('create_not_allowed');
    return this.db.transaction(async (tx) => {
      const row = (await crud.insertRow(tx, def, body, actor.id)) as Record<string, unknown>;
      await insertAudit(tx, { actorId: actor.id, action: 'create', entityType: def.name, entityId: String(row.id ?? row.code) });
      return row;
    });
  }

  async update(def: ResourceDef, id: string, body: unknown, actor: AuthUser) {
    return this.db.transaction(async (tx) => {
      const { row, changed } = await crud.updateRow(tx, def, id, body);
      await insertAudit(tx, { actorId: actor.id, action: 'update', entityType: def.name, entityId: id, details: { fields: changed } });
      return row;
    });
  }

  async remove(def: ResourceDef, id: string, actor: AuthUser) {
    if (!def.allowDelete) throw forbidden('delete_not_allowed');
    await this.db.transaction(async (tx) => {
      await crud.deleteRow(tx, def, id);
      await insertAudit(tx, { actorId: actor.id, action: 'delete', entityType: def.name, entityId: id });
    });
  }

  async overview() {
    const { rows } = await this.db.query(
      `SELECT (SELECT count(*) FROM users)::int AS users,
              (SELECT count(*) FROM users WHERE created_at >= now() - interval '7 days')::int AS new_users_week,
              (SELECT count(*) FROM typing_test_results WHERE created_at >= date_trunc('day', now()))::int AS results_today,
              (SELECT count(*) FROM typing_test_results WHERE status = 'flagged')::int AS flagged_results,
              (SELECT count(*) FROM security_events WHERE created_at >= now() - interval '1 day')::int AS security_events_day,
              (SELECT count(*) FROM texts)::int AS texts,
              (SELECT count(*) FROM lessons)::int AS lessons,
              (SELECT count(*) FROM certificates WHERE revoked_at IS NULL)::int AS certificates`,
    );
    return rows[0];
  }

  async users(search: string | undefined, limit: number, offset: number) {
    const pattern = search ? `%${search.replace(/[%_\\]/g, '\\$&')}%` : null;
    const { rows } = await this.db.query<{
      id: string; username: string; email: string; role: Role; status: string; created_at: Date; last_login_at: Date | null; xp: number; total: number;
    }>(
      `SELECT u.id, u.username, u.email, u.role, u.status, u.created_at, u.last_login_at, p.xp, count(*) OVER()::int AS total
         FROM users u JOIN user_profiles p ON p.user_id = u.id
        WHERE ($1::text IS NULL OR u.username ILIKE $1)
        ORDER BY u.created_at DESC LIMIT $2 OFFSET $3`,
      [pattern, limit, offset],
    );
    return {
      total: rows[0]?.total ?? 0,
      items: rows.map(({ email, total: _total, ...rest }) => ({ ...rest, email: maskEmail(email) })),
    };
  }

  /** Cambia estado o rol. Reglas: nadie se modifica a sí mismo; solo superadmin cambia roles o toca a otros admins. */
  async updateUser(actor: AuthUser, userId: string, changes: { status?: 'active' | 'suspended'; role?: Role }) {
    if (actor.id === userId) throw forbidden('cannot_modify_self');
    const { rows } = await this.db.query<{ role: Role }>('SELECT role FROM users WHERE id = $1', [userId]);
    const target = rows[0];
    if (!target) throw notFound('user_not_found');
    if (changes.role !== undefined && actor.role !== 'superadmin') throw forbidden('insufficient_role');
    if (hasRole(target.role, 'admin') && actor.role !== 'superadmin') throw forbidden('insufficient_role');
    await this.db.transaction(async (tx) => {
      if (changes.status) {
        await tx.query('UPDATE users SET status = $2 WHERE id = $1', [userId, changes.status]);
        if (changes.status === 'suspended') await tx.query('DELETE FROM sessions WHERE user_id = $1', [userId]);
      }
      if (changes.role) await tx.query('UPDATE users SET role = $2 WHERE id = $1', [userId, changes.role]);
      await insertAudit(tx, { actorId: actor.id, action: 'update_user', entityType: 'users', entityId: userId, details: changes });
    });
  }

  async flaggedResults(limit: number, offset: number) {
    const { rows } = await this.db.query(
      `SELECT r.id, u.username, r.language, r.kind, r.mode, r.duration_seconds, r.wpm, r.raw_wpm, r.accuracy, r.consistency,
              r.flags, r.created_at
         FROM typing_test_results r JOIN users u ON u.id = r.user_id
        WHERE r.status = 'flagged' ORDER BY r.created_at DESC LIMIT $1 OFFSET $2`,
      [limit, offset],
    );
    return rows;
  }

  /** Revisión manual: aprobar devuelve el resultado al ranking si su prueba era clasificatoria. */
  async reviewResult(actor: AuthUser, resultId: string, decision: 'approve' | 'reject') {
    await this.db.transaction(async (tx) => {
      const { rowCount } = await tx.query(
        `UPDATE typing_test_results r
            SET status = $2::varchar,
                is_ranked = ($2::varchar = 'valid' AND (SELECT t.is_ranked FROM typing_tests t WHERE t.id = r.test_id)),
                reviewed_by = $3, reviewed_at = now()
          WHERE r.id = $1 AND r.status = 'flagged'`,
        [resultId, decision === 'approve' ? 'valid' : 'rejected', actor.id],
      );
      if (rowCount === 0) throw notFound('result_not_found');
      await insertAudit(tx, { actorId: actor.id, action: `review_${decision}`, entityType: 'typing_test_results', entityId: resultId });
    });
  }

  securityEvents(limit: number, offset: number) {
    return listSecurityEvents(this.db, limit, offset);
  }

  audit(limit: number, offset: number) {
    return listAudit(this.db, limit, offset);
  }

  async certificates(search: string | undefined, limit: number, offset: number) {
    const pattern = search ? `%${search.replace(/[%_\\]/g, '\\$&')}%` : null;
    const { rows } = await this.db.query(
      `SELECT c.id, c.code, u.username, c.holder_name, c.wpm, c.accuracy, c.language, c.category, c.issued_at, c.revoked_at, c.revoke_reason
         FROM certificates c JOIN users u ON u.id = c.user_id
        WHERE ($1::text IS NULL OR c.code ILIKE $1 OR u.username ILIKE $1)
        ORDER BY c.issued_at DESC LIMIT $2 OFFSET $3`,
      [pattern, limit, offset],
    );
    return rows;
  }

  async revokeCertificate(actor: AuthUser, id: string, reason: string) {
    await this.db.transaction(async (tx) => {
      if (!(await revoke(tx, id, reason))) throw notFound('certificate_not_found');
      await insertAudit(tx, { actorId: actor.id, action: 'revoke_certificate', entityType: 'certificates', entityId: id, details: { reason } });
    });
  }

  settings() {
    return this.platform.allSettings();
  }

  async updateSettings(actor: AuthUser, values: Record<string, unknown>) {
    const keys = Object.keys(values);
    if (keys.length === 0 || !keys.every(isSettingKey)) throw badRequest('unknown_setting');
    await this.db.transaction(async (tx) => {
      for (const key of keys) {
        if (!isSettingKey(key)) continue;
        try {
          await this.platform.setSetting(tx, key, values[key], actor.id);
        } catch {
          throw badRequest('invalid_setting_value', { key });
        }
      }
      await insertAudit(tx, { actorId: actor.id, action: 'update_settings', entityType: 'app_settings', details: { keys } });
    });
    return this.platform.allSettings();
  }
}
