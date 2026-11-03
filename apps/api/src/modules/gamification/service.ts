/**
 * Gamificación: XP, rachas, niveles, logros y temas desbloqueados.
 * Toda la progresión se deriva de actividad real registrada.
 */
import {
  THEMES,
  activeStreak,
  isAchievementRule,
  isThemeUnlocked,
  levelFromXp,
  levelProgress,
  ruleMet,
  ruleProgress,
  updateStreak,
  utcDay,
} from '@manitype/core';
import type { Db, Queryable } from '../../db/adapter.js';
import * as repo from './repository.js';

export interface UnlockedAchievement {
  code: string;
  name: Record<string, string>;
  description: Record<string, string>;
  icon: string;
  xpReward: number;
  rewardTheme: string | null;
}

export interface ActivityOutcome {
  xpAwarded: number;
  levelBefore: number;
  levelAfter: number;
  streak: number;
  achievements: UnlockedAchievement[];
}

export class GamificationService {
  constructor(private readonly db: Db) {}

  /**
   * Registra actividad del usuario: suma XP, actualiza la racha y evalúa logros.
   * Debe llamarse dentro de la transacción que guarda la actividad.
   */
  async recordActivity(tx: Queryable, userId: string, xp: number, now = new Date()): Promise<ActivityOutcome> {
    const profile = await repo.lockProfile(tx, userId);
    const levelBefore = levelFromXp(profile.xp);
    const streak = updateStreak(
      { current: profile.current_streak, longest: profile.longest_streak, lastActivityDay: profile.last_activity_date },
      utcDay(now),
    );
    await repo.saveProgress(tx, userId, {
      xp: profile.xp + Math.max(0, xp),
      currentStreak: streak.current,
      longestStreak: streak.longest,
      lastActivityDay: streak.lastActivityDay,
    });
    const achievements = await this.evaluateAchievements(tx, userId);
    const bonus = achievements.reduce((acc, a) => acc + a.xpReward, 0);
    const xpAfter = profile.xp + Math.max(0, xp) + bonus;
    return { xpAwarded: Math.max(0, xp) + bonus, levelBefore, levelAfter: levelFromXp(xpAfter), streak: streak.current, achievements };
  }

  /** Desbloquea los logros cuyas reglas se cumplen. Repite si las recompensas de XP desbloquean más. */
  async evaluateAchievements(tx: Queryable, userId: string): Promise<UnlockedAchievement[]> {
    const unlocked: UnlockedAchievement[] = [];
    for (let pass = 0; pass < 3; pass++) {
      const snapshot = await repo.loadSnapshot(tx, userId);
      const full = { ...snapshot, level: levelFromXp(snapshot.xp) };
      const candidates = (await repo.lockedAchievements(tx, userId)).filter((a) => isAchievementRule(a.rule) && ruleMet(a.rule, full));
      if (candidates.length === 0) break;
      let gained = 0;
      for (const achievement of candidates) {
        if (!(await repo.unlock(tx, userId, achievement.id))) continue;
        gained += achievement.xp_reward;
        unlocked.push({
          code: achievement.code,
          name: achievement.name,
          description: achievement.description,
          icon: achievement.icon,
          xpReward: achievement.xp_reward,
          rewardTheme: achievement.reward_theme,
        });
      }
      if (gained === 0) break;
      await repo.addXp(tx, userId, gained);
    }
    return unlocked;
  }

  async catalog(userId: string | null) {
    const rows = await repo.catalog(this.db, userId);
    const snapshot = userId ? await repo.loadSnapshot(this.db, userId) : null;
    const full = snapshot ? { ...snapshot, level: levelFromXp(snapshot.xp) } : null;
    return rows.map((a) => ({
      code: a.code,
      category: a.category,
      name: a.name,
      description: a.description,
      icon: a.icon,
      xpReward: a.xp_reward,
      rewardTheme: a.reward_theme,
      unlockedAt: a.unlocked_at,
      progress: full && isAchievementRule(a.rule) ? ruleProgress(a.rule, full) : null,
    }));
  }

  async unlockedThemes(q: Queryable, userId: string, xp: number): Promise<string[]> {
    const codes = await repo.unlockedCodes(q, userId);
    const level = levelFromXp(xp);
    return THEMES.filter((t) => isThemeUnlocked(t, level, codes)).map((t) => t.id);
  }

  static describeLevel(xp: number) {
    return levelProgress(xp);
  }

  static currentStreak(current: number, lastActivityDay: string | null, now = new Date()): number {
    return activeStreak({ current, longest: current, lastActivityDay }, utcDay(now));
  }
}
