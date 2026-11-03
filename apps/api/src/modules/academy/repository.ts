import { json, type Queryable } from '../../db/adapter.js';

export interface CourseRow {
  id: number;
  slug: string;
  language: string;
  layout: string;
  title: string;
  description: string;
  lesson_count: number;
}

export async function listCourses(q: Queryable, language: string | null): Promise<CourseRow[]> {
  const { rows } = await q.query<CourseRow>(
    `SELECT c.id, c.slug, c.language, c.layout, c.title, c.description,
            (SELECT count(*) FROM lessons l WHERE l.course_id = c.id AND l.is_published)::int AS lesson_count
       FROM courses c
      WHERE c.is_published AND ($1::text IS NULL OR c.language = $1)
      ORDER BY c.sort_order, c.id`,
    [language],
  );
  return rows;
}

export async function findCourseBySlug(q: Queryable, slug: string): Promise<CourseRow | undefined> {
  const { rows } = await q.query<CourseRow>(
    `SELECT c.id, c.slug, c.language, c.layout, c.title, c.description,
            (SELECT count(*) FROM lessons l WHERE l.course_id = c.id AND l.is_published)::int AS lesson_count
       FROM courses c WHERE c.slug = $1 AND c.is_published`,
    [slug],
  );
  return rows[0];
}

export interface LessonRow {
  id: number;
  course_id: number;
  slug: string;
  sort_order: number;
  level: string;
  category: string;
  title: string;
  objective: string;
  instructions: string;
  new_keys: string;
  target_wpm: number;
  min_accuracy: number;
  exercise_count: number;
}

const LESSON_COLUMNS = `l.id, l.course_id, l.slug, l.sort_order, l.level, l.category, l.title, l.objective, l.instructions,
  l.new_keys, l.target_wpm, l.min_accuracy,
  (SELECT count(*) FROM exercises e WHERE e.lesson_id = l.id)::int AS exercise_count`;

export async function listLessons(q: Queryable, courseId: number): Promise<LessonRow[]> {
  const { rows } = await q.query<LessonRow>(
    `SELECT ${LESSON_COLUMNS} FROM lessons l WHERE l.course_id = $1 AND l.is_published ORDER BY l.sort_order, l.id`,
    [courseId],
  );
  return rows;
}

export async function findLesson(q: Queryable, id: number): Promise<LessonRow | undefined> {
  const { rows } = await q.query<LessonRow>(`SELECT ${LESSON_COLUMNS} FROM lessons l WHERE l.id = $1 AND l.is_published`, [id]);
  return rows[0];
}

export interface ExerciseRow {
  id: number;
  lesson_id: number;
  sort_order: number;
  kind: string;
  content: string;
}

export async function listExercises(q: Queryable, lessonId: number): Promise<ExerciseRow[]> {
  const { rows } = await q.query<ExerciseRow>(
    'SELECT id, lesson_id, sort_order, kind, content FROM exercises WHERE lesson_id = $1 ORDER BY sort_order, id',
    [lessonId],
  );
  return rows;
}

export interface ExerciseContext extends ExerciseRow {
  language: string;
  layout: string;
  target_wpm: number;
  min_accuracy: number;
}

export async function findExerciseContext(q: Queryable, exerciseId: number): Promise<ExerciseContext | undefined> {
  const { rows } = await q.query<ExerciseContext>(
    `SELECT e.id, e.lesson_id, e.sort_order, e.kind, e.content, c.language, c.layout, l.target_wpm, l.min_accuracy
       FROM exercises e JOIN lessons l ON l.id = e.lesson_id JOIN courses c ON c.id = l.course_id
      WHERE e.id = $1 AND l.is_published AND c.is_published`,
    [exerciseId],
  );
  return rows[0];
}

export interface ProgressRow {
  lesson_id: number;
  status: 'in_progress' | 'completed';
  best_wpm: number;
  best_accuracy: number;
  stars: number;
  attempts: number;
  exercise_stars: Record<string, number>;
  completed_at: Date | null;
}

export async function progressForCourse(q: Queryable, userId: string, courseId: number): Promise<ProgressRow[]> {
  const { rows } = await q.query<ProgressRow>(
    `SELECT p.lesson_id, p.status, p.best_wpm, p.best_accuracy, p.stars, p.attempts, p.exercise_stars, p.completed_at
       FROM lesson_progress p JOIN lessons l ON l.id = p.lesson_id
      WHERE p.user_id = $1 AND l.course_id = $2`,
    [userId, courseId],
  );
  return rows;
}

export async function lockProgress(tx: Queryable, userId: string, lessonId: number): Promise<ProgressRow | undefined> {
  const { rows } = await tx.query<ProgressRow>(
    `SELECT lesson_id, status, best_wpm, best_accuracy, stars, attempts, exercise_stars, completed_at
       FROM lesson_progress WHERE user_id = $1 AND lesson_id = $2 FOR UPDATE`,
    [userId, lessonId],
  );
  return rows[0];
}

export async function saveProgress(
  tx: Queryable,
  userId: string,
  lessonId: number,
  values: { status: string; bestWpm: number; bestAccuracy: number; stars: number; attempts: number; exerciseStars: Record<string, number>; completed: boolean },
): Promise<void> {
  await tx.query(
    `INSERT INTO lesson_progress (user_id, lesson_id, status, best_wpm, best_accuracy, stars, attempts, exercise_stars, completed_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, CASE WHEN $9 THEN now() END)
     ON CONFLICT (user_id, lesson_id) DO UPDATE SET
       status = EXCLUDED.status, best_wpm = EXCLUDED.best_wpm, best_accuracy = EXCLUDED.best_accuracy,
       stars = EXCLUDED.stars, attempts = EXCLUDED.attempts, exercise_stars = EXCLUDED.exercise_stars,
       completed_at = coalesce(lesson_progress.completed_at, EXCLUDED.completed_at)`,
    [userId, lessonId, values.status, values.bestWpm, values.bestAccuracy, values.stars, values.attempts, json(values.exerciseStars), values.completed],
  );
}

export async function nextLessonId(q: Queryable, lessonId: number): Promise<number | null> {
  const { rows } = await q.query<{ id: number }>(
    `SELECT n.id FROM lessons cur JOIN lessons n ON n.course_id = cur.course_id AND n.is_published
      WHERE cur.id = $1 AND (n.sort_order, n.id) > (cur.sort_order, cur.id)
      ORDER BY n.sort_order, n.id LIMIT 1`,
    [lessonId],
  );
  return rows[0]?.id ?? null;
}
