import { findTheme } from '@manitype/core';
import type { Db } from '../../db/adapter.js';
import { badRequest, forbidden, notFound } from '../../lib/errors.js';
import { GamificationService } from '../gamification/service.js';
import * as repo from './repository.js';
import type { UpdateProfileInput, UpdateSettingsInput } from './schemas.js';

export class UsersService {
  constructor(
    private readonly db: Db,
    private readonly gamification: GamificationService,
  ) {}

  async updateProfile(userId: string, input: UpdateProfileInput): Promise<void> {
    await repo.updateProfile(this.db, userId, input);
  }

  /** Guarda ajustes; los temas bloqueados (recompensas) se rechazan. */
  async updateSettings(userId: string, input: UpdateSettingsInput): Promise<void> {
    if (input.theme !== undefined) {
      if (!findTheme(input.theme)) throw badRequest('unknown_theme');
      const { rows } = await this.db.query<{ xp: number }>('SELECT xp FROM user_profiles WHERE user_id = $1', [userId]);
      const unlocked = await this.gamification.unlockedThemes(this.db, userId, rows[0]?.xp ?? 0);
      if (!unlocked.includes(input.theme)) throw forbidden('theme_locked');
    }
    await repo.updateSettings(this.db, userId, input);
  }

  /**
   * Perfil público. Un perfil privado solo muestra el nombre de usuario a terceros.
   * Nunca se exponen email, rol ni datos de sesión.
   */
  async publicProfile(username: string, viewerId: string | null) {
    const row = await repo.findPublicProfile(this.db, username);
    if (!row || row.status !== 'active') throw notFound('user_not_found');
    const isOwner = viewerId === row.id;
    if (row.visibility === 'private' && !isOwner) {
      return { username: row.username, private: true as const };
    }
    const showStats = row.show_stats || isOwner;
    return {
      username: row.username,
      private: false as const,
      isOwner,
      displayName: row.display_name,
      avatar: row.avatar,
      avatarColor: row.avatar_color,
      country: row.country,
      bio: row.bio,
      joinedAt: row.created_at,
      level: GamificationService.describeLevel(row.xp),
      currentStreak: GamificationService.currentStreak(row.current_streak, row.last_activity_date),
      longestStreak: row.longest_streak,
      stats: showStats ? await repo.publicStats(this.db, row.id) : null,
      records: showStats ? await repo.personalRecords(this.db, row.id) : [],
      achievements: await repo.unlockedAchievements(this.db, row.id),
    };
  }
}
