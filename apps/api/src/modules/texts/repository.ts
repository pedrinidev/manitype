import type { Queryable } from '../../db/adapter.js';

export type TextType = 'phrase' | 'paragraph';
export type TextDifficulty = 'easy' | 'medium' | 'hard';

export interface TextRow {
  id: number;
  title: string | null;
  content: string;
  difficulty: TextDifficulty;
  topic: string;
  char_count: number;
  source: string;
  attribution: string | null;
}

/**
 * Textos publicados en orden pseudoaleatorio estable para una semilla
 * (md5 de id+semilla), de modo que la selección sea reproducible.
 */
export async function pickTexts(
  q: Queryable,
  options: { language: string; type: TextType; difficulty?: TextDifficulty; seed: number; limit: number },
): Promise<TextRow[]> {
  const { rows } = await q.query<TextRow>(
    `SELECT id, title, content, difficulty, topic, char_count, source, attribution
       FROM texts
      WHERE is_published AND language = $1 AND type = $2 AND ($3::text IS NULL OR difficulty = $3)
      ORDER BY md5(id::text || ':' || $4::text)
      LIMIT $5`,
    [options.language, options.type, options.difficulty ?? null, options.seed, options.limit],
  );
  return rows;
}
