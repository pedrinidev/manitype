/**
 * Academia: cursos → lecciones → ejercicios, con progreso por usuario.
 * Una lección se completa cuando todos sus ejercicios tienen al menos 1 estrella;
 * sus estrellas son el mínimo de las estrellas de sus ejercicios.
 */
import { evaluateLesson, xpForLesson, type LessonEvaluation } from '@manitype/core';
import type { Db, Queryable } from '../../db/adapter.js';
import { notFound } from '../../lib/errors.js';
import * as repo from './repository.js';

export interface LessonOutcome {
  evaluation: LessonEvaluation;
  lessonStars: number;
  lessonCompleted: boolean;
  exercisesCompleted: number;
  exerciseCount: number;
  nextLessonId: number | null;
  /** XP extra por mejorar las estrellas de la lección. */
  bonusXp: number;
}

export class AcademyService {
  constructor(private readonly db: Db) {}

  async courses(language: string | null, userId: string | null) {
    const courses = await repo.listCourses(this.db, language);
    return Promise.all(
      courses.map(async (course) => {
        const progress = userId ? await repo.progressForCourse(this.db, userId, course.id) : [];
        return {
          slug: course.slug,
          language: course.language,
          layout: course.layout,
          title: course.title,
          description: course.description,
          lessonCount: course.lesson_count,
          completedLessons: progress.filter((p) => p.status === 'completed').length,
        };
      }),
    );
  }

  async course(slug: string, userId: string | null) {
    const course = await repo.findCourseBySlug(this.db, slug);
    if (!course) throw notFound('course_not_found');
    const lessons = await repo.listLessons(this.db, course.id);
    const progress = userId ? await repo.progressForCourse(this.db, userId, course.id) : [];
    const byLesson = new Map(progress.map((p) => [p.lesson_id, p]));
    return {
      slug: course.slug,
      language: course.language,
      layout: course.layout,
      title: course.title,
      description: course.description,
      lessons: lessons.map((lesson) => ({
        id: lesson.id,
        slug: lesson.slug,
        order: lesson.sort_order,
        level: lesson.level,
        category: lesson.category,
        title: lesson.title,
        objective: lesson.objective,
        newKeys: lesson.new_keys,
        targetWpm: lesson.target_wpm,
        minAccuracy: lesson.min_accuracy,
        exerciseCount: lesson.exercise_count,
        progress: formatProgress(byLesson.get(lesson.id)),
      })),
    };
  }

  async lesson(id: number, userId: string | null) {
    const lesson = await repo.findLesson(this.db, id);
    if (!lesson) throw notFound('lesson_not_found');
    const exercises = await repo.listExercises(this.db, id);
    const progress = userId ? await repo.lockProgress(this.db, userId, id) : undefined;
    const courseRow = await this.db.query<{ slug: string; language: string; layout: string; title: string }>(
      'SELECT slug, language, layout, title FROM courses WHERE id = $1',
      [lesson.course_id],
    );
    return {
      id: lesson.id,
      course: courseRow.rows[0],
      slug: lesson.slug,
      level: lesson.level,
      category: lesson.category,
      title: lesson.title,
      objective: lesson.objective,
      instructions: lesson.instructions,
      newKeys: lesson.new_keys,
      targetWpm: lesson.target_wpm,
      minAccuracy: lesson.min_accuracy,
      nextLessonId: await repo.nextLessonId(this.db, id),
      exercises: exercises.map((e) => ({ id: e.id, order: e.sort_order, kind: e.kind, content: e.content })),
      progress: formatProgress(progress),
    };
  }

  /** Aplica el resultado de un ejercicio al progreso de la lección (en la transacción del resultado). */
  async applyExerciseResult(
    tx: Queryable,
    userId: string,
    exercise: repo.ExerciseContext,
    wpm: number,
    accuracy: number,
  ): Promise<LessonOutcome> {
    const evaluation = evaluateLesson(wpm, accuracy, { targetWpm: exercise.target_wpm, minAccuracy: exercise.min_accuracy });
    const current = await repo.lockProgress(tx, userId, exercise.lesson_id);
    const exercises = await repo.listExercises(tx, exercise.lesson_id);
    const exerciseStars = { ...(current?.exercise_stars ?? {}) };
    const key = String(exercise.id);
    exerciseStars[key] = Math.max(exerciseStars[key] ?? 0, evaluation.stars);

    const starValues = exercises.map((e) => exerciseStars[String(e.id)] ?? 0);
    const completed = exercises.length > 0 && starValues.every((s) => s >= 1);
    const lessonStars = completed ? Math.min(...starValues) : 0;
    const previousStars = current?.stars ?? 0;
    const bonusXp = lessonStars > previousStars ? xpForLesson(lessonStars, true) - xpForLesson(previousStars, previousStars > 0) : 0;

    await repo.saveProgress(tx, userId, exercise.lesson_id, {
      status: completed || current?.status === 'completed' ? 'completed' : 'in_progress',
      bestWpm: Math.max(current?.best_wpm ?? 0, wpm),
      bestAccuracy: Math.max(current?.best_accuracy ?? 0, accuracy),
      stars: Math.max(previousStars, lessonStars),
      attempts: (current?.attempts ?? 0) + 1,
      exerciseStars,
      completed,
    });
    return {
      evaluation,
      lessonStars: Math.max(previousStars, lessonStars),
      lessonCompleted: completed || current?.status === 'completed',
      exercisesCompleted: starValues.filter((s) => s >= 1).length,
      exerciseCount: exercises.length,
      nextLessonId: await repo.nextLessonId(tx, exercise.lesson_id),
      bonusXp: Math.max(0, bonusXp),
    };
  }

  findExercise(q: Queryable, exerciseId: number) {
    return repo.findExerciseContext(q, exerciseId);
  }
}

function formatProgress(row: repo.ProgressRow | undefined) {
  if (!row) return null;
  return {
    status: row.status,
    bestWpm: row.best_wpm,
    bestAccuracy: row.best_accuracy,
    stars: row.stars,
    attempts: row.attempts,
    exerciseStars: row.exercise_stars,
    completedAt: row.completed_at,
  };
}
