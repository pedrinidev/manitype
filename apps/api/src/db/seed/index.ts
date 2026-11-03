/**
 * Datos iniciales idempotentes. No crea usuarios ni resultados ficticios:
 * solo contenido y, si se configura, la cuenta de superadministrador.
 */
import type { AppConfig } from '../../config/env.js';
import { hashPassword } from '../../lib/crypto.js';
import { findUserByLogin, insertUser } from '../../modules/auth/repository.js';
import { json, type Db } from '../adapter.js';
import { ACHIEVEMENT_ROWS, GAME_ROWS, LANGUAGE_ROWS } from './catalog.js';
import { buildCourse } from './curriculum.js';
import { TEXTS } from './texts.js';

export interface SeedReport {
  languages: number;
  courses: number;
  lessons: number;
  exercises: number;
  texts: number;
  achievements: number;
  games: number;
  admin: 'created' | 'exists' | 'skipped';
}

export async function seed(db: Db, config: Pick<AppConfig, 'scryptCost' | 'seedAdmin'>): Promise<SeedReport> {
  const report: SeedReport = { languages: 0, courses: 0, lessons: 0, exercises: 0, texts: 0, achievements: 0, games: 0, admin: 'skipped' };

  await db.transaction(async (tx) => {
    for (const lang of LANGUAGE_ROWS) {
      const r = await tx.query('INSERT INTO languages (code, name, native_name) VALUES ($1, $2, $3) ON CONFLICT (code) DO NOTHING', [
        lang.code,
        lang.name,
        lang.nativeName,
      ]);
      report.languages += r.rowCount;
    }

    for (const language of ['es', 'en'] as const) {
      const course = buildCourse(language);
      const existing = await tx.query('SELECT 1 FROM courses WHERE slug = $1', [course.slug]);
      if (existing.rows.length > 0) continue;
      const { rows } = await tx.query<{ id: number }>(
        `INSERT INTO courses (slug, language, layout, title, description, sort_order) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
        [course.slug, course.language, course.layout, course.title, course.description, language === 'es' ? 1 : 2],
      );
      report.courses++;
      const courseId = rows[0]!.id;
      for (const [index, lesson] of course.lessons.entries()) {
        const inserted = await tx.query<{ id: number }>(
          `INSERT INTO lessons (course_id, slug, sort_order, level, category, title, objective, instructions, new_keys, target_wpm, min_accuracy)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING id`,
          [courseId, lesson.slug, (index + 1) * 10, lesson.level, lesson.category, lesson.title, lesson.objective, lesson.instructions, lesson.newKeys, lesson.targetWpm, lesson.minAccuracy],
        );
        report.lessons++;
        for (const [order, exercise] of lesson.exercises.entries()) {
          await tx.query('INSERT INTO exercises (lesson_id, sort_order, kind, content) VALUES ($1, $2, $3, $4)', [
            inserted.rows[0]!.id,
            order + 1,
            exercise.kind,
            exercise.content,
          ]);
          report.exercises++;
        }
      }
    }

    const textCount = await tx.query<{ n: number }>('SELECT count(*)::int AS n FROM texts');
    if ((textCount.rows[0]?.n ?? 0) === 0) {
      for (const [language, texts] of Object.entries(TEXTS)) {
        for (const text of texts) {
          await tx.query(
            `INSERT INTO texts (language, type, title, content, difficulty, topic, source) VALUES ($1, $2, $3, $4, $5, $6, 'original')`,
            [language, text.type, text.title ?? null, text.content, text.difficulty, text.topic],
          );
          report.texts++;
        }
      }
    }

    for (const [index, achievement] of ACHIEVEMENT_ROWS.entries()) {
      const r = await tx.query(
        `INSERT INTO achievements (code, category, name, description, icon, rule, xp_reward, reward_theme, sort_order)
         VALUES ($1, $2, $3::jsonb, $4::jsonb, $5, $6::jsonb, $7, $8, $9) ON CONFLICT (code) DO NOTHING`,
        [
          achievement.code, achievement.category, json(achievement.name), json(achievement.description), achievement.icon,
          json(achievement.rule), achievement.xpReward, achievement.rewardTheme ?? null, (index + 1) * 10,
        ],
      );
      report.achievements += r.rowCount;
    }

    for (const game of GAME_ROWS) {
      const r = await tx.query(
        `INSERT INTO games (slug, name, description, config, sort_order) VALUES ($1, $2::jsonb, $3::jsonb, $4::jsonb, $5)
         ON CONFLICT (slug) DO NOTHING`,
        [game.slug, json(game.name), json(game.description), json(game.config), game.sortOrder],
      );
      report.games += r.rowCount;
    }

    for (const [key, value] of [['registration_open', true], ['races_enabled', true], ['announcement', '']] as const) {
      await tx.query('INSERT INTO app_settings (key, value) VALUES ($1, $2::jsonb) ON CONFLICT (key) DO NOTHING', [key, json(value)]);
    }
  });

  const admin = config.seedAdmin;
  if (admin) {
    if (await findUserByLogin(db, admin.username)) {
      report.admin = 'exists';
    } else {
      const passwordHash = await hashPassword(admin.password, config.scryptCost);
      await db.transaction((tx) =>
        insertUser(tx, {
          username: admin.username,
          email: admin.email,
          passwordHash,
          role: 'superadmin',
          uiLanguage: 'es',
          exerciseLanguage: 'es',
          layout: 'es-qwerty',
          avatar: 'crown',
          avatarColor: '#ff6b4a',
        }),
      );
      report.admin = 'created';
    }
  }
  return report;
}
