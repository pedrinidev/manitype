/** Metadatos de interfaz de los recursos administrables (el servidor valida cada campo). */
import { LANGUAGES, LAYOUT_IDS, SKILL_TIERS, THEMES, type Role } from '@manitype/core';

export type FieldType = 'text' | 'textarea' | 'number' | 'boolean' | 'select' | 'json' | 'datetime' | 'i18n';

export interface FieldSpec {
  key: string;
  type: FieldType;
  options?: readonly string[];
  nullable?: boolean;
}

export interface ResourceSpec {
  minRole: Role;
  columns: string[];
  fields: FieldSpec[];
  filters?: { key: string; options: readonly string[] }[];
  allowCreate: boolean;
  allowDelete: boolean;
  idKey: string;
}

const CATEGORIES = ['intro', 'theory', 'home_row', 'top_row', 'bottom_row', 'capitals', 'numbers', 'punctuation', 'symbols', 'combined', 'words', 'phrases', 'paragraphs', 'advanced'];

export const RESOURCE_SPECS: Record<string, ResourceSpec> = {
  courses: {
    minRole: 'editor', idKey: 'id', allowCreate: true, allowDelete: true,
    columns: ['id', 'slug', 'language', 'title', 'isPublished'],
    filters: [{ key: 'language', options: LANGUAGES }],
    fields: [
      { key: 'slug', type: 'text' }, { key: 'language', type: 'select', options: LANGUAGES }, { key: 'layout', type: 'select', options: LAYOUT_IDS },
      { key: 'title', type: 'text' }, { key: 'description', type: 'textarea' }, { key: 'sortOrder', type: 'number' }, { key: 'isPublished', type: 'boolean' },
    ],
  },
  lessons: {
    minRole: 'editor', idKey: 'id', allowCreate: true, allowDelete: true,
    columns: ['id', 'courseId', 'sortOrder', 'level', 'title', 'isPublished'],
    fields: [
      { key: 'courseId', type: 'number' }, { key: 'slug', type: 'text' }, { key: 'sortOrder', type: 'number' }, { key: 'level', type: 'select', options: SKILL_TIERS },
      { key: 'category', type: 'select', options: CATEGORIES }, { key: 'title', type: 'text' }, { key: 'objective', type: 'textarea' }, { key: 'instructions', type: 'textarea' },
      { key: 'newKeys', type: 'text' }, { key: 'targetWpm', type: 'number' }, { key: 'minAccuracy', type: 'number' }, { key: 'isPublished', type: 'boolean' },
    ],
  },
  exercises: {
    minRole: 'editor', idKey: 'id', allowCreate: true, allowDelete: true,
    columns: ['id', 'lessonId', 'sortOrder', 'kind', 'content'],
    fields: [{ key: 'lessonId', type: 'number' }, { key: 'sortOrder', type: 'number' }, { key: 'kind', type: 'select', options: ['drill', 'words', 'phrase', 'paragraph'] }, { key: 'content', type: 'textarea' }],
  },
  texts: {
    minRole: 'editor', idKey: 'id', allowCreate: true, allowDelete: true,
    columns: ['id', 'language', 'type', 'difficulty', 'topic', 'content'],
    filters: [{ key: 'language', options: LANGUAGES }, { key: 'type', options: ['phrase', 'paragraph'] }, { key: 'difficulty', options: ['easy', 'medium', 'hard'] }],
    fields: [
      { key: 'language', type: 'select', options: LANGUAGES }, { key: 'type', type: 'select', options: ['phrase', 'paragraph'] }, { key: 'title', type: 'text', nullable: true },
      { key: 'content', type: 'textarea' }, { key: 'difficulty', type: 'select', options: ['easy', 'medium', 'hard'] }, { key: 'topic', type: 'text' },
      { key: 'source', type: 'select', options: ['original', 'licensed'] }, { key: 'license', type: 'text', nullable: true }, { key: 'attribution', type: 'text', nullable: true },
      { key: 'isPublished', type: 'boolean' },
    ],
  },
  achievements: {
    minRole: 'editor', idKey: 'id', allowCreate: true, allowDelete: true,
    columns: ['id', 'code', 'category', 'xpReward', 'isActive'],
    fields: [
      { key: 'code', type: 'text' }, { key: 'category', type: 'text' }, { key: 'name', type: 'i18n' }, { key: 'description', type: 'i18n' }, { key: 'icon', type: 'text' },
      { key: 'rule', type: 'json' }, { key: 'xpReward', type: 'number' }, { key: 'rewardTheme', type: 'select', options: THEMES.map((th) => th.id), nullable: true },
      { key: 'isActive', type: 'boolean' }, { key: 'sortOrder', type: 'number' },
    ],
  },
  challenges: {
    minRole: 'editor', idKey: 'id', allowCreate: true, allowDelete: true,
    columns: ['period', 'language', 'title', 'startsAt', 'endsAt'],
    filters: [{ key: 'language', options: LANGUAGES }, { key: 'period', options: ['daily', 'weekly', 'monthly'] }],
    fields: [
      { key: 'period', type: 'select', options: ['daily', 'weekly', 'monthly'] }, { key: 'language', type: 'select', options: LANGUAGES }, { key: 'title', type: 'text' },
      { key: 'mode', type: 'select', options: ['words', 'numbers', 'punctuation', 'symbols', 'combos'] }, { key: 'durationSeconds', type: 'number' }, { key: 'goalWpm', type: 'number' },
      { key: 'goalAccuracy', type: 'number' }, { key: 'xpReward', type: 'number' }, { key: 'startsAt', type: 'datetime' }, { key: 'endsAt', type: 'datetime' },
    ],
  },
  games: {
    minRole: 'admin', idKey: 'id', allowCreate: false, allowDelete: false,
    columns: ['id', 'slug', 'isEnabled', 'sortOrder'],
    fields: [{ key: 'name', type: 'i18n' }, { key: 'description', type: 'i18n' }, { key: 'isEnabled', type: 'boolean' }, { key: 'config', type: 'json' }, { key: 'sortOrder', type: 'number' }],
  },
  languages: {
    minRole: 'admin', idKey: 'code', allowCreate: false, allowDelete: false,
    columns: ['code', 'name', 'nativeName', 'enabled'],
    fields: [{ key: 'name', type: 'text' }, { key: 'nativeName', type: 'text' }, { key: 'enabled', type: 'boolean' }],
  },
};
