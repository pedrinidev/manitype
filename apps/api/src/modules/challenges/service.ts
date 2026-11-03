/**
 * Desafíos diarios, semanales y mensuales. Se crean bajo demanda (idempotente)
 * con una semilla derivada del periodo, de modo que todos los participantes
 * escriben exactamente el mismo texto.
 */
import { generateText, type Difficulty, type LanguageCode, type TestMode } from '@manitype/core';
import type { Db, Queryable } from '../../db/adapter.js';
import { sha256 } from '../../lib/crypto.js';
import { gone, notFound } from '../../lib/errors.js';
import * as repo from './repository.js';

type Period = repo.ChallengeRow['period'];

interface PeriodPlan {
  mode: TestMode;
  difficulty?: Difficulty;
  durationSeconds: number;
  goalWpm: number;
  goalAccuracy: number;
  xpReward: number;
  title: Record<LanguageCode, string>;
}

export const CHALLENGE_PLANS: Record<Period, PeriodPlan> = {
  daily: {
    mode: 'words', durationSeconds: 30, goalWpm: 40, goalAccuracy: 95, xpReward: 50,
    title: { es: 'Desafío diario', en: 'Daily challenge' },
  },
  weekly: {
    mode: 'punctuation', durationSeconds: 60, goalWpm: 45, goalAccuracy: 94, xpReward: 150,
    title: { es: 'Desafío semanal', en: 'Weekly challenge' },
  },
  monthly: {
    mode: 'words', difficulty: 'hard', durationSeconds: 120, goalWpm: 50, goalAccuracy: 96, xpReward: 400,
    title: { es: 'Desafío mensual', en: 'Monthly challenge' },
  },
};

/** Inicio y fin (UTC) del periodo que contiene `now`. */
export function periodBounds(period: Period, now: Date): { start: Date; end: Date } {
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth();
  const d = now.getUTCDate();
  if (period === 'daily') return { start: new Date(Date.UTC(y, m, d)), end: new Date(Date.UTC(y, m, d + 1)) };
  if (period === 'weekly') {
    const mondayOffset = (now.getUTCDay() + 6) % 7;
    return { start: new Date(Date.UTC(y, m, d - mondayOffset)), end: new Date(Date.UTC(y, m, d - mondayOffset + 7)) };
  }
  return { start: new Date(Date.UTC(y, m, 1)), end: new Date(Date.UTC(y, m + 1, 1)) };
}

function seedFor(period: Period, language: string, start: Date): number {
  return Number.parseInt(sha256(`${period}:${language}:${start.toISOString()}`).slice(0, 8), 16) & 0x7fffffff;
}

export interface ChallengeOutcome {
  challengeId: string;
  attempts: number;
  bestScore: number;
  improved: boolean;
  goalMet: boolean;
  newlyCompleted: boolean;
  xpReward: number;
}

export class ChallengesService {
  constructor(private readonly db: Db) {}

  async ensureCurrent(language: LanguageCode, now = new Date()): Promise<void> {
    for (const period of Object.keys(CHALLENGE_PLANS) as Period[]) {
      const plan = CHALLENGE_PLANS[period];
      const { start, end } = periodBounds(period, now);
      const seed = seedFor(period, language, start);
      await repo.insertChallengeIfMissing(this.db, {
        period,
        language,
        title: plan.title[language],
        mode: plan.mode,
        duration_seconds: plan.durationSeconds,
        seed,
        target_text: generateText({ mode: plan.mode, language, durationSeconds: plan.durationSeconds, difficulty: plan.difficulty }, seed),
        goal_wpm: plan.goalWpm,
        goal_accuracy: plan.goalAccuracy,
        xp_reward: plan.xpReward,
        starts_at: start,
        ends_at: end,
      });
    }
  }

  async current(language: LanguageCode, userId: string | null) {
    await this.ensureCurrent(language);
    const challenges = await repo.activeChallenges(this.db, language);
    return Promise.all(challenges.map((c) => this.describe(c, userId, 10)));
  }

  /**
   * Detalle con el texto: los invitados lo escriben en su navegador (sin
   * ranking ni XP). Los usuarios registrados reciben el mismo texto en una
   * sesión emitida por el servidor, que es la única que puntúa.
   */
  async detail(id: string, userId: string | null) {
    const challenge = await repo.findChallenge(this.db, id);
    if (!challenge) throw notFound('challenge_not_found');
    return { ...(await this.describe(challenge, userId, 50)), text: challenge.target_text };
  }

  /** Comprueba que el desafío existe y está activo (para emitir una prueba). */
  async requireActive(q: Queryable, id: string): Promise<repo.ChallengeRow> {
    const challenge = await repo.findChallenge(q, id);
    if (!challenge) throw notFound('challenge_not_found');
    const now = Date.now();
    if (now < challenge.starts_at.getTime() || now >= challenge.ends_at.getTime()) throw gone('challenge_closed');
    return challenge;
  }

  findById(q: Queryable, id: string) {
    return repo.findChallenge(q, id);
  }

  /** Aplica un intento; solo los resultados válidos pueden mejorar la marca. */
  async applyResult(
    tx: Queryable,
    userId: string,
    challenge: repo.ChallengeRow,
    result: { id: string; wpm: number; accuracy: number; score: number; valid: boolean },
  ): Promise<ChallengeOutcome> {
    if (!result.valid) {
      await repo.incrementAttempts(tx, challenge.id, userId);
      const row = await repo.lockResult(tx, challenge.id, userId);
      return { challengeId: challenge.id, attempts: row?.attempts ?? 1, bestScore: row?.best_score ?? 0, improved: false, goalMet: false, newlyCompleted: false, xpReward: 0 };
    }
    const current = await repo.lockResult(tx, challenge.id, userId);
    const goalMet = result.wpm >= challenge.goal_wpm && result.accuracy >= challenge.goal_accuracy;
    const improved = !current || result.score > current.best_score;
    const wasCompleted = current?.completed ?? false;
    await repo.saveResult(tx, {
      challengeId: challenge.id,
      userId,
      resultId: improved ? result.id : null,
      wpm: improved ? result.wpm : (current?.best_wpm ?? 0),
      accuracy: improved ? result.accuracy : (current?.best_accuracy ?? 0),
      score: improved ? result.score : (current?.best_score ?? 0),
      attempts: (current?.attempts ?? 0) + 1,
      completed: wasCompleted || goalMet,
    });
    const newlyCompleted = goalMet && !wasCompleted;
    return {
      challengeId: challenge.id,
      attempts: (current?.attempts ?? 0) + 1,
      bestScore: improved ? result.score : (current?.best_score ?? 0),
      improved,
      goalMet,
      newlyCompleted,
      xpReward: newlyCompleted ? challenge.xp_reward : 0,
    };
  }

  private async describe(c: repo.ChallengeRow, userId: string | null, boardSize: number) {
    return {
      id: c.id,
      period: c.period,
      language: c.language,
      title: c.title,
      mode: c.mode,
      durationSeconds: c.duration_seconds,
      goalWpm: c.goal_wpm,
      goalAccuracy: c.goal_accuracy,
      xpReward: c.xp_reward,
      startsAt: c.starts_at,
      endsAt: c.ends_at,
      participants: await repo.participantCount(this.db, c.id),
      leaderboard: await repo.challengeBoard(this.db, c.id, boardSize),
      myResult: userId ? await repo.userResult(this.db, c.id, userId) : null,
    };
  }
}
