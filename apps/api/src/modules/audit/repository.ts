import { json, type Queryable } from '../../db/adapter.js';

export interface AuditEntry {
  actorId: string | null;
  action: string;
  entityType: string;
  entityId?: string | number | null;
  details?: Record<string, unknown>;
}

export interface SecurityEvent {
  userId: string | null;
  eventType: string;
  severity: 'info' | 'warning' | 'critical';
  details?: Record<string, unknown>;
}

export async function insertAudit(q: Queryable, entry: AuditEntry): Promise<void> {
  await q.query(
    `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, details) VALUES ($1, $2, $3, $4, $5::jsonb)`,
    [entry.actorId, entry.action, entry.entityType, entry.entityId == null ? null : String(entry.entityId), json(entry.details ?? {})],
  );
}

export async function insertSecurityEvent(q: Queryable, event: SecurityEvent): Promise<void> {
  await q.query(`INSERT INTO security_events (user_id, event_type, severity, details) VALUES ($1, $2, $3, $4::jsonb)`, [
    event.userId,
    event.eventType,
    event.severity,
    json(event.details ?? {}),
  ]);
}

export async function listAudit(q: Queryable, limit: number, offset: number) {
  const { rows } = await q.query(
    `SELECT a.id, a.action, a.entity_type, a.entity_id, a.details, a.created_at, u.username AS actor
       FROM audit_logs a LEFT JOIN users u ON u.id = a.actor_id
      ORDER BY a.created_at DESC, a.id DESC LIMIT $1 OFFSET $2`,
    [limit, offset],
  );
  return rows;
}

export async function listSecurityEvents(q: Queryable, limit: number, offset: number) {
  const { rows } = await q.query(
    `SELECT e.id, e.event_type, e.severity, e.details, e.created_at, u.username
       FROM security_events e LEFT JOIN users u ON u.id = e.user_id
      ORDER BY e.created_at DESC, e.id DESC LIMIT $1 OFFSET $2`,
    [limit, offset],
  );
  return rows;
}
