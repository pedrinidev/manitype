/**
 * Recursos de contenido administrables con un CRUD genérico.
 * Cada campo se declara con su columna (lista blanca) y su validación.
 */
import { LANGUAGES, LAYOUT_IDS, SKILL_TIERS, TEST_MODES, THEMES, generateText, isAchievementRule, type Role } from '@manitype/core';
import { z } from 'zod';
import { randomSeedInt } from '../../lib/crypto.js';

export interface FieldDef {
  column: string;
  schema: z.ZodType;
  json?: boolean;
}

export interface ResourceDef {
  name: string;
  table: string;
  minRole: Role;
  fields: Record<string, FieldDef>;
  /** Columnas adicionales de solo lectura que se devuelven. */
  readonly: string[];
  searchColumns: string[];
  /** Filtros exactos permitidos en el listado: parámetro → columna. */
  filters: Record<string, string>;
  orderBy: string;
  allowCreate: boolean;
  allowDelete: boolean;
  /** Valores calculados en la creación (p. ej. autor o semilla). */
  onCreate?: (values: Record<string, unknown>, actorId: string) => Record<string, unknown>;
}

const slug = z.string().regex(/^[a-z0-9-]{1,64}$/);
const i18nText = (max: number) => z.object({ es: z.string().min(1).max(max), en: z.string().min(1).max(max) }).strict();
const lang = z.enum(LANGUAGES);

export const RESOURCES: Record<string, ResourceDef> = {
  courses: {
    name: 'courses',
    table: 'courses',
    minRole: 'editor',
    fields: {
      slug: { column: 'slug', schema: slug },
      language: { column: 'language', schema: lang },
      layout: { column: 'layout', schema: z.enum(LAYOUT_IDS) },
      title: { column: 'title', schema: z.string().min(1).max(120) },
      description: { column: 'description', schema: z.string().max(2000) },
      sortOrder: { column: 'sort_order', schema: z.number().int() },
      isPublished: { column: 'is_published', schema: z.boolean() },
    },
    readonly: ['id', 'created_at', 'updated_at'],
    searchColumns: ['title', 'slug'],
    filters: { language: 'language' },
    orderBy: 'language, sort_order, id',
    allowCreate: true,
    allowDelete: true,
  },
  lessons: {
    name: 'lessons',
    table: 'lessons',
    minRole: 'editor',
    fields: {
      courseId: { column: 'course_id', schema: z.number().int().positive() },
      slug: { column: 'slug', schema: slug },
      sortOrder: { column: 'sort_order', schema: z.number().int() },
      level: { column: 'level', schema: z.enum(SKILL_TIERS) },
      category: {
        column: 'category',
        schema: z.enum(['intro', 'theory', 'home_row', 'top_row', 'bottom_row', 'capitals', 'numbers', 'punctuation', 'symbols', 'combined', 'words', 'phrases', 'paragraphs', 'advanced']),
      },
      title: { column: 'title', schema: z.string().min(1).max(120) },
      objective: { column: 'objective', schema: z.string().min(1).max(1000) },
      instructions: { column: 'instructions', schema: z.string().min(1).max(5000) },
      newKeys: { column: 'new_keys', schema: z.string().max(64) },
      targetWpm: { column: 'target_wpm', schema: z.number().int().min(1).max(250) },
      minAccuracy: { column: 'min_accuracy', schema: z.number().int().min(50).max(100) },
      isPublished: { column: 'is_published', schema: z.boolean() },
    },
    readonly: ['id', 'created_at', 'updated_at'],
    searchColumns: ['title', 'slug'],
    filters: { courseId: 'course_id' },
    orderBy: 'course_id, sort_order, id',
    allowCreate: true,
    allowDelete: true,
  },
  exercises: {
    name: 'exercises',
    table: 'exercises',
    minRole: 'editor',
    fields: {
      lessonId: { column: 'lesson_id', schema: z.number().int().positive() },
      sortOrder: { column: 'sort_order', schema: z.number().int() },
      kind: { column: 'kind', schema: z.enum(['drill', 'words', 'phrase', 'paragraph']) },
      content: { column: 'content', schema: z.string().min(1).max(5000) },
    },
    readonly: ['id', 'created_at', 'updated_at'],
    searchColumns: ['content'],
    filters: { lessonId: 'lesson_id' },
    orderBy: 'lesson_id, sort_order, id',
    allowCreate: true,
    allowDelete: true,
  },
  texts: {
    name: 'texts',
    table: 'texts',
    minRole: 'editor',
    fields: {
      language: { column: 'language', schema: lang },
      type: { column: 'type', schema: z.enum(['phrase', 'paragraph']) },
      title: { column: 'title', schema: z.string().max(120).nullable() },
      content: { column: 'content', schema: z.string().min(10).max(5000) },
      difficulty: { column: 'difficulty', schema: z.enum(['easy', 'medium', 'hard']) },
      topic: { column: 'topic', schema: z.string().min(1).max(32) },
      source: { column: 'source', schema: z.enum(['original', 'licensed']) },
      license: { column: 'license', schema: z.string().max(64).nullable() },
      attribution: { column: 'attribution', schema: z.string().max(200).nullable() },
      isPublished: { column: 'is_published', schema: z.boolean() },
    },
    readonly: ['id', 'char_count', 'created_at', 'updated_at'],
    searchColumns: ['content', 'title', 'topic'],
    filters: { language: 'language', type: 'type', difficulty: 'difficulty' },
    orderBy: 'language, type, id',
    allowCreate: true,
    allowDelete: true,
    onCreate: (_values, actorId) => ({ created_by: actorId }),
  },
  achievements: {
    name: 'achievements',
    table: 'achievements',
    minRole: 'editor',
    fields: {
      code: { column: 'code', schema: z.string().regex(/^[a-z0-9_]{1,48}$/) },
      category: { column: 'category', schema: z.string().min(1).max(24) },
      name: { column: 'name', schema: i18nText(80), json: true },
      description: { column: 'description', schema: i18nText(240), json: true },
      icon: { column: 'icon', schema: z.string().min(1).max(32) },
      rule: { column: 'rule', schema: z.unknown().refine(isAchievementRule, 'invalid_rule'), json: true },
      xpReward: { column: 'xp_reward', schema: z.number().int().min(0).max(10000) },
      rewardTheme: { column: 'reward_theme', schema: z.enum(THEMES.map((t) => t.id) as [string, ...string[]]).nullable() },
      isActive: { column: 'is_active', schema: z.boolean() },
      sortOrder: { column: 'sort_order', schema: z.number().int() },
    },
    readonly: ['id', 'created_at', 'updated_at'],
    searchColumns: ['code', 'category'],
    filters: {},
    orderBy: 'sort_order, id',
    allowCreate: true,
    allowDelete: true,
  },
  challenges: {
    name: 'challenges',
    table: 'challenges',
    minRole: 'editor',
    fields: {
      period: { column: 'period', schema: z.enum(['daily', 'weekly', 'monthly']) },
      language: { column: 'language', schema: lang },
      title: { column: 'title', schema: z.string().min(1).max(120) },
      mode: { column: 'mode', schema: z.enum(['words', 'numbers', 'punctuation', 'symbols', 'combos']) },
      durationSeconds: { column: 'duration_seconds', schema: z.number().int().min(5).max(600) },
      goalWpm: { column: 'goal_wpm', schema: z.number().int().min(1).max(250) },
      goalAccuracy: { column: 'goal_accuracy', schema: z.number().int().min(50).max(100) },
      xpReward: { column: 'xp_reward', schema: z.number().int().min(0).max(10000) },
      startsAt: { column: 'starts_at', schema: z.iso.datetime({ offset: true }) },
      endsAt: { column: 'ends_at', schema: z.iso.datetime({ offset: true }) },
    },
    readonly: ['id', 'seed', 'target_text', 'created_at', 'updated_at'],
    searchColumns: ['title'],
    filters: { language: 'language', period: 'period' },
    orderBy: 'starts_at DESC',
    allowCreate: true,
    allowDelete: true,
    onCreate: (values, actorId) => {
      const seed = randomSeedInt();
      const mode = values.mode as (typeof TEST_MODES)[number];
      const text = generateText(
        { mode, language: values.language as (typeof LANGUAGES)[number], durationSeconds: values.duration_seconds as number },
        seed,
      );
      return { seed, target_text: text, created_by: actorId };
    },
  },
  games: {
    name: 'games',
    table: 'games',
    minRole: 'admin',
    fields: {
      name: { column: 'name', schema: i18nText(60), json: true },
      description: { column: 'description', schema: i18nText(400), json: true },
      isEnabled: { column: 'is_enabled', schema: z.boolean() },
      config: { column: 'config', schema: z.record(z.string(), z.union([z.number(), z.string(), z.boolean()])), json: true },
      sortOrder: { column: 'sort_order', schema: z.number().int() },
    },
    readonly: ['id', 'slug', 'created_at', 'updated_at'],
    searchColumns: ['slug'],
    filters: {},
    orderBy: 'sort_order, id',
    allowCreate: false,
    allowDelete: false,
  },
  languages: {
    name: 'languages',
    table: 'languages',
    minRole: 'admin',
    fields: {
      name: { column: 'name', schema: z.string().min(1).max(40) },
      nativeName: { column: 'native_name', schema: z.string().min(1).max(40) },
      enabled: { column: 'enabled', schema: z.boolean() },
    },
    readonly: ['code', 'created_at', 'updated_at'],
    searchColumns: ['name'],
    filters: {},
    orderBy: 'code',
    allowCreate: false,
    allowDelete: false,
  },
};

/** Clave primaria por recurso (languages usa `code`). */
export function idColumn(def: ResourceDef): string {
  return def.table === 'languages' ? 'code' : 'id';
}
