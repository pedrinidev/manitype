import type { Role } from '@manitype/core';
import type { Queryable } from '../../db/adapter.js';

export interface UserRow {
  id: string;
  username: string;
  email: string;
  password_hash: string;
  role: Role;
  status: 'active' | 'suspended';
}

export async function findUserByLogin(q: Queryable, identifier: string): Promise<UserRow | undefined> {
  const { rows } = await q.query<UserRow>(
    `SELECT id, username, email, password_hash, role, status FROM users
      WHERE lower(username) = lower($1) OR lower(email) = lower($1) LIMIT 1`,
    [identifier],
  );
  return rows[0];
}

export async function findUserById(q: Queryable, id: string): Promise<UserRow | undefined> {
  const { rows } = await q.query<UserRow>('SELECT id, username, email, password_hash, role, status FROM users WHERE id = $1', [id]);
  return rows[0];
}

export async function usernameTaken(q: Queryable, username: string): Promise<boolean> {
  const { rows } = await q.query('SELECT 1 FROM users WHERE lower(username) = lower($1)', [username]);
  return rows.length > 0;
}

export async function emailTaken(q: Queryable, email: string): Promise<boolean> {
  const { rows } = await q.query('SELECT 1 FROM users WHERE lower(email) = lower($1)', [email]);
  return rows.length > 0;
}

export interface NewUser {
  username: string;
  email: string;
  passwordHash: string;
  role?: Role;
  uiLanguage: string;
  exerciseLanguage: string;
  layout: string;
  avatar: string;
  avatarColor: string;
}

/** Crea usuario, perfil y ajustes (debe ejecutarse en una transacción). */
export async function insertUser(tx: Queryable, user: NewUser): Promise<string> {
  const { rows } = await tx.query<{ id: string }>(
    `INSERT INTO users (username, email, password_hash, role) VALUES ($1, $2, $3, $4) RETURNING id`,
    [user.username, user.email, user.passwordHash, user.role ?? 'user'],
  );
  const id = rows[0]!.id;
  await tx.query(`INSERT INTO user_profiles (user_id, display_name, avatar, avatar_color) VALUES ($1, $2, $3, $4)`, [
    id,
    user.username,
    user.avatar,
    user.avatarColor,
  ]);
  await tx.query(
    `INSERT INTO user_settings (user_id, ui_language, exercise_language, keyboard_layout) VALUES ($1, $2, $3, $4)`,
    [id, user.uiLanguage, user.exerciseLanguage, user.layout],
  );
  return id;
}

export async function insertSession(q: Queryable, userId: string, tokenHash: string, userAgent: string | null, ttlDays: number): Promise<void> {
  await q.query(
    `INSERT INTO sessions (user_id, token_hash, user_agent, expires_at) VALUES ($1, $2, $3, now() + make_interval(days => $4))`,
    [userId, tokenHash, userAgent?.slice(0, 200) ?? null, ttlDays],
  );
}

export async function deleteSessionById(q: Queryable, sessionId: string): Promise<void> {
  await q.query('DELETE FROM sessions WHERE id = $1', [sessionId]);
}

export async function deleteOtherSessions(q: Queryable, userId: string, keepSessionId: string | null): Promise<void> {
  await q.query('DELETE FROM sessions WHERE user_id = $1 AND ($2::uuid IS NULL OR id <> $2::uuid)', [userId, keepSessionId]);
}

export async function deleteExpiredSessions(q: Queryable): Promise<number> {
  return (await q.query('DELETE FROM sessions WHERE expires_at < now()')).rowCount;
}

export async function updatePasswordHash(q: Queryable, userId: string, hash: string): Promise<void> {
  await q.query('UPDATE users SET password_hash = $2 WHERE id = $1', [userId, hash]);
}

export async function touchLogin(q: Queryable, userId: string): Promise<void> {
  await q.query('UPDATE users SET last_login_at = now() WHERE id = $1', [userId]);
}

export async function deleteUser(q: Queryable, userId: string): Promise<void> {
  await q.query('DELETE FROM users WHERE id = $1', [userId]);
}

export interface MeRow {
  id: string;
  username: string;
  role: Role;
  created_at: Date;
  display_name: string;
  avatar: string;
  avatar_color: string;
  country: string | null;
  bio: string;
  visibility: 'public' | 'private';
  show_stats: boolean;
  xp: number;
  current_streak: number;
  longest_streak: number;
  last_activity_date: string | null;
  ui_language: string;
  exercise_language: string;
  keyboard_layout: string;
  theme: string;
  accent_color: string | null;
  font_size: number;
  caret_style: string;
  stop_on_error: boolean;
  show_keyboard: boolean;
  sound_enabled: boolean;
  test_mode: string;
  test_duration: number;
}

export async function findMe(q: Queryable, userId: string): Promise<MeRow | undefined> {
  const { rows } = await q.query<MeRow>(
    `SELECT u.id, u.username, u.role, u.created_at,
            p.display_name, p.avatar, p.avatar_color, p.country, p.bio, p.visibility, p.show_stats, p.xp,
            p.current_streak, p.longest_streak, p.last_activity_date,
            s.ui_language, s.exercise_language, s.keyboard_layout, s.theme, s.accent_color, s.font_size,
            s.caret_style, s.stop_on_error, s.show_keyboard, s.sound_enabled, s.test_mode, s.test_duration
       FROM users u
       JOIN user_profiles p ON p.user_id = u.id
       JOIN user_settings s ON s.user_id = u.id
      WHERE u.id = $1`,
    [userId],
  );
  return rows[0];
}
