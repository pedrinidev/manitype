/**
 * Pruebas verificadas (ADR-006): el servidor emite el texto, reproduce el
 * registro de pulsaciones con @manitype/core y decide el resultado oficial.
 */
import {
  DEFAULT_LAYOUT,
  RANKED_DURATIONS,
  checkLogShape,
  generateText,
  replay,
  validateResult,
  xpForTest,
  type Keystroke,
  type LanguageCode,
  type TestMetrics,
  type TimelinePoint,
} from '@manitype/core';
import type { Db, Queryable } from '../../db/adapter.js';
import { randomSeedInt } from '../../lib/crypto.js';
import { AppError, badRequest, conflict, gone, notFound, unprocessable } from '../../lib/errors.js';
import type { AcademyService, LessonOutcome } from '../academy/service.js';
import { insertSecurityEvent } from '../audit/repository.js';
import type { ChallengeOutcome, ChallengesService } from '../challenges/service.js';
import type { ActivityOutcome, GamificationService } from '../gamification/service.js';
import { pickTexts } from '../texts/repository.js';
import * as repo from './repository.js';
import type { CreateTestInput, ResultsFilter } from './schemas.js';

/** Tiempo extra de validez de una sesión de prueba (segundos). */
const SESSION_GRACE_SECONDS = 60 * 60;
/** Se guarda el registro de pulsaciones de pruebas clasificatorias y marcadas (auditoría). */
const KEEP_LOG_FOR_RANKED = true;

export interface IssuedTest {
  id: string;
  text: string;
  kind: string;
  mode: string;
  language: string;
  layout: string;
  durationSeconds: number | null;
  wordCount: number | null;
  stopOnError: boolean;
  isRanked: boolean;
}

export interface SubmitOutcome {
  result: TestMetrics & { id: string; status: 'valid' | 'flagged'; flags: string[]; isRanked: boolean; xpAwarded: number; createdAt: Date };
  timeline: TimelinePoint[];
  personalRecord: { category: string; isNew: boolean; previousWpm: number | null } | null;
  progress: ActivityOutcome;
  lesson: LessonOutcome | null;
  challenge: ChallengeOutcome | null;
}

export function isRankedConfig(input: { kind: string; mode: string; durationSeconds?: number | null; stopOnError: boolean; difficulty?: string }): boolean {
  return (
    input.kind === 'test' &&
    input.mode === 'words' &&
    !input.stopOnError &&
    (input.difficulty === undefined || input.difficulty === 'normal') &&
    (RANKED_DURATIONS as readonly number[]).includes(input.durationSeconds ?? -1)
  );
}

export function recordCategory(durationSeconds: number | null, wordCount: number | null): string {
  return durationSeconds ? `time:${durationSeconds}` : `words:${wordCount ?? 0}`;
}

export class TestsService {
  constructor(
    private readonly db: Db,
    private readonly gamification: GamificationService,
    private readonly academy: AcademyService,
    private readonly challenges: ChallengesService,
  ) {}

  async create(userId: string, input: CreateTestInput): Promise<IssuedTest> {
    const seed = randomSeedInt();
    let { mode, language } = input;
    let layout = input.layout ?? DEFAULT_LAYOUT[language];
    let durationSeconds = input.durationSeconds ?? null;
    let wordCount = durationSeconds ? null : (input.wordCount ?? 25);
    let text: string;
    let textId: number | null = null;
    let lessonId: number | null = null;
    let exerciseId: number | null = null;
    let challengeId: string | null = null;
    let stopOnError = input.stopOnError;

    if (input.kind === 'lesson') {
      const exercise = await this.academy.findExercise(this.db, input.exerciseId!);
      if (!exercise) throw notFound('exercise_not_found');
      text = exercise.content;
      mode = 'custom';
      language = exercise.language as LanguageCode;
      layout = exercise.layout as typeof layout;
      lessonId = exercise.lesson_id;
      exerciseId = exercise.id;
      durationSeconds = null;
      wordCount = null;
    } else if (input.kind === 'challenge') {
      const challenge = await this.challenges.requireActive(this.db, input.challengeId!);
      text = challenge.target_text;
      mode = challenge.mode as typeof mode;
      language = challenge.language as LanguageCode;
      layout = DEFAULT_LAYOUT[language];
      durationSeconds = challenge.duration_seconds;
      wordCount = null;
      challengeId = challenge.id;
      stopOnError = false;
    } else if (mode === 'phrases' || mode === 'texts') {
      const texts = await pickTexts(this.db, {
        language,
        type: mode === 'phrases' ? 'phrase' : 'paragraph',
        seed,
        limit: durationSeconds ? 30 : 1,
      });
      if (texts.length === 0) throw unprocessable('no_texts_available');
      textId = texts[0]!.id;
      text = generateText({ mode, language, durationSeconds: durationSeconds ?? undefined, sourceTexts: texts.map((t) => t.content) }, seed);
    } else {
      text = generateText(
        {
          mode,
          language,
          durationSeconds: durationSeconds ?? undefined,
          wordCount: wordCount ?? undefined,
          difficulty: input.difficulty,
          letters: input.letters,
          weakKeys: input.weakKeys,
          customText: input.customText,
          customAsWordList: input.customAsWordList,
        },
        seed,
      );
    }
    if (!text) throw badRequest('empty_text');

    const isRanked = isRankedConfig({ kind: input.kind, mode, durationSeconds, stopOnError, difficulty: input.difficulty });
    const row = await repo.insertTest(this.db, {
      userId,
      kind: input.kind,
      mode,
      language,
      layout,
      durationSeconds,
      wordCount,
      seed,
      targetText: text,
      textId,
      lessonId,
      exerciseId,
      challengeId,
      raceId: null,
      stopOnError,
      isRanked,
      ttlSeconds: (durationSeconds ?? 0) + SESSION_GRACE_SECONDS,
    });
    return { id: row.id, text, kind: input.kind, mode, language, layout, durationSeconds, wordCount, stopOnError, isRanked };
  }

  /** Valida y guarda el resultado de una sesión emitida. Idempotencia: cada sesión se usa una vez. */
  async submit(userId: string, testId: string, log: unknown[], now = new Date()): Promise<SubmitOutcome> {
    if (!checkLogShape(log)) {
      await insertSecurityEvent(this.db, { userId, eventType: 'invalid_keystroke_log', severity: 'warning', details: { testId } });
      throw badRequest('invalid_log');
    }
    try {
      return await this.db.transaction((tx) => this.finalize(tx, userId, testId, log, now));
    } catch (error) {
      if (error instanceof AppError && error.code === 'result_rejected') {
        await repo.setTestStatus(this.db, testId, 'rejected');
        await insertSecurityEvent(this.db, { userId, eventType: 'result_rejected', severity: 'warning', details: { testId, flags: error.details } });
      }
      throw error;
    }
  }

  /** Núcleo del guardado; también lo usan las carreras multijugador. */
  async finalize(tx: Queryable, userId: string, testId: string, log: Keystroke[], now: Date): Promise<SubmitOutcome> {
    const test = await repo.lockTest(tx, testId, userId);
    if (!test) throw notFound('test_not_found');
    if (test.status !== 'issued') throw conflict('test_already_submitted');
    if (test.expires_at.getTime() < now.getTime()) throw gone('test_expired');

    const timeLimitMs = test.duration_seconds ? test.duration_seconds * 1000 : undefined;
    const { metrics, timeline, stats, session } = replay(test.target_text, log, {
      stopOnError: test.stop_on_error,
      timeLimitMs,
      collectStats: true,
    });
    if (!timeLimitMs && !session.finished) throw badRequest('test_incomplete');

    const outcome = validateResult({ metrics, log, serverElapsedMs: now.getTime() - test.issued_at.getTime() });
    if (outcome.status === 'rejected') throw unprocessable('result_rejected', outcome.flags);

    const valid = outcome.status === 'valid';
    const isRanked = test.is_ranked && valid;
    const testXp = valid ? xpForTest(metrics.correctChars, metrics.accuracy) : 0;
    const saved = await repo.insertResult(tx, {
      test,
      metrics,
      status: outcome.status,
      flags: outcome.flags,
      isRanked,
      xpAwarded: testXp,
      keystrokeLog: KEEP_LOG_FOR_RANKED && (test.is_ranked || !valid) ? log : null,
    });
    await repo.setTestStatus(tx, test.id, 'completed');

    let personalRecord: SubmitOutcome['personalRecord'] = null;
    let lesson: LessonOutcome | null = null;
    let challenge: ChallengeOutcome | null = null;
    let bonusXp = 0;

    if (valid && stats) await repo.upsertStatistics(tx, userId, test.language, stats);

    if (valid && test.kind === 'test') {
      const category = recordCategory(test.duration_seconds, test.word_count);
      const previous = await repo.findRecord(tx, userId, test.language, test.mode, category);
      const isNew = !previous || metrics.wpm > previous.wpm;
      if (isNew) {
        await repo.saveRecord(tx, { userId, language: test.language, mode: test.mode, category, resultId: saved.id, wpm: metrics.wpm, accuracy: metrics.accuracy });
      }
      personalRecord = { category, isNew, previousWpm: previous?.wpm ?? null };
    }

    if (test.kind === 'lesson' && test.exercise_id && valid) {
      const exercise = await this.academy.findExercise(tx, test.exercise_id);
      if (exercise) {
        lesson = await this.academy.applyExerciseResult(tx, userId, exercise, metrics.wpm, metrics.accuracy);
        bonusXp += lesson.bonusXp;
      }
    }

    if (test.kind === 'challenge' && test.challenge_id) {
      const row = await this.challenges.findById(tx, test.challenge_id);
      if (row) {
        challenge = await this.challenges.applyResult(tx, userId, row, { id: saved.id, wpm: metrics.wpm, accuracy: metrics.accuracy, score: metrics.score, valid });
        bonusXp += challenge.xpReward;
      }
    }

    const progress = await this.gamification.recordActivity(tx, userId, testXp + bonusXp, now);
    return {
      result: { ...metrics, id: saved.id, status: outcome.status, flags: outcome.flags, isRanked, xpAwarded: testXp, createdAt: saved.created_at },
      timeline,
      personalRecord,
      progress,
      lesson,
      challenge,
    };
  }

  list(userId: string, filter: ResultsFilter) {
    return repo.listResults(this.db, userId, filter);
  }

  cleanup() {
    return repo.deleteExpiredTests(this.db);
  }
}
