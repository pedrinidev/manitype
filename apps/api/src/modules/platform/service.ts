/**
 * Configuración general de la plataforma (app_settings) y estadísticas públicas.
 */
import { z } from 'zod';
import { json, type Db, type Queryable } from '../../db/adapter.js';

/** Ajustes conocidos, con su validación y valor por defecto. */
export const SETTING_SCHEMAS = {
  registration_open: z.boolean(),
  races_enabled: z.boolean(),
  announcement: z.string().max(280),
} as const;

export type SettingKey = keyof typeof SETTING_SCHEMAS;
export type SettingValue<K extends SettingKey> = z.infer<(typeof SETTING_SCHEMAS)[K]>;

const DEFAULTS: { [K in SettingKey]: SettingValue<K> } = {
  registration_open: true,
  races_enabled: true,
  announcement: '',
};

export function isSettingKey(key: string): key is SettingKey {
  return Object.hasOwn(SETTING_SCHEMAS, key);
}

export class PlatformService {
  constructor(private readonly db: Db) {}

  async getSetting<K extends SettingKey>(key: K, q: Queryable = this.db): Promise<SettingValue<K>> {
    const { rows } = await q.query<{ value: unknown }>('SELECT value FROM app_settings WHERE key = $1', [key]);
    const parsed = SETTING_SCHEMAS[key].safeParse(rows[0]?.value);
    return (parsed.success ? parsed.data : DEFAULTS[key]) as SettingValue<K>;
  }

  async allSettings(): Promise<{ [K in SettingKey]: SettingValue<K> }> {
    const result = { ...DEFAULTS };
    for (const key of Object.keys(SETTING_SCHEMAS) as SettingKey[]) {
      (result as Record<string, unknown>)[key] = await this.getSetting(key);
    }
    return result;
  }

  async setSetting(q: Queryable, key: SettingKey, value: unknown, actorId: string): Promise<void> {
    const parsed = SETTING_SCHEMAS[key].parse(value);
    await q.query(
      `INSERT INTO app_settings (key, value, updated_by, updated_at) VALUES ($1, $2::jsonb, $3, now())
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = now()`,
      [key, json(parsed), actorId],
    );
  }

  /** Estadísticas generales reales para la portada. */
  async publicStats() {
    const { rows } = await this.db.query<{
      users: number;
      tests: number;
      keystrokes: number;
      tests_today: number;
      races: number;
    }>(
      `SELECT (SELECT count(*) FROM users WHERE status = 'active')::int AS users,
              (SELECT count(*) FROM typing_test_results WHERE status = 'valid')::int AS tests,
              (SELECT coalesce(sum(typed_keystrokes), 0) FROM typing_test_results WHERE status = 'valid')::bigint AS keystrokes,
              (SELECT count(*) FROM typing_test_results WHERE status = 'valid' AND created_at >= date_trunc('day', now()))::int AS tests_today,
              (SELECT count(*) FROM races WHERE status = 'finished')::int AS races`,
    );
    return rows[0]!;
  }
}
