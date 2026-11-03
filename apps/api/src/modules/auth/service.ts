import { DEFAULT_LAYOUT, type LanguageCode } from '@manitype/core';
import type { AppConfig } from '../../config/env.js';
import type { Db } from '../../db/adapter.js';
import { getDummyHash, hashPassword, needsRehash, randomToken, sha256, verifyPassword } from '../../lib/crypto.js';
import { conflict, forbidden, unauthorized } from '../../lib/errors.js';
import { insertSecurityEvent } from '../audit/repository.js';
import { GamificationService } from '../gamification/service.js';
import type { PlatformService } from '../platform/service.js';
import * as repo from './repository.js';
import type { RegisterInput } from './schemas.js';

export const AVATARS = ['keycap', 'caret', 'spark', 'wave', 'orbit', 'leaf', 'bolt', 'crown'] as const;
const AVATAR_COLORS = ['#ff6b4a', '#8b7cff', '#2ec4b6', '#ffb020', '#4cc9f0', '#f15bb5', '#7bd389', '#e2e8f0'];

export interface SessionResult {
  userId: string;
  token: string;
}

export class AuthService {
  constructor(
    private readonly db: Db,
    private readonly config: AppConfig,
    private readonly gamification: GamificationService,
    private readonly platform: PlatformService,
  ) {}

  async register(input: RegisterInput, userAgent: string | null): Promise<SessionResult> {
    if (!(await this.platform.getSetting('registration_open'))) throw forbidden('registration_closed');
    if (await repo.usernameTaken(this.db, input.username)) throw conflict('username_taken');
    if (await repo.emailTaken(this.db, input.email)) throw conflict('email_taken');
    const passwordHash = await hashPassword(input.password, this.config.scryptCost);
    const exerciseLanguage: LanguageCode = input.exerciseLanguage ?? input.uiLanguage ?? 'es';
    const seed = Number.parseInt(sha256(input.username.toLowerCase()).slice(0, 8), 16);
    const userId = await this.db.transaction(async (tx) =>
      repo.insertUser(tx, {
        username: input.username,
        email: input.email,
        passwordHash,
        uiLanguage: input.uiLanguage ?? 'es',
        exerciseLanguage,
        layout: DEFAULT_LAYOUT[exerciseLanguage],
        avatar: AVATARS[seed % AVATARS.length]!,
        avatarColor: AVATAR_COLORS[seed % AVATAR_COLORS.length]!,
      }),
    ).catch((error: unknown) => {
      // Carrera entre dos registros simultáneos: la restricción única decide.
      if (error instanceof Error && /users_(username|email)_lower_idx/.test(error.message)) {
        throw conflict(error.message.includes('email') ? 'email_taken' : 'username_taken');
      }
      throw error;
    });
    return { userId, token: await this.createSession(userId, userAgent) };
  }

  async login(identifier: string, password: string, userAgent: string | null): Promise<SessionResult> {
    const user = await repo.findUserByLogin(this.db, identifier);
    const valid = await verifyPassword(password, user?.password_hash ?? (await getDummyHash(this.config.scryptCost)));
    if (!user || !valid) {
      await insertSecurityEvent(this.db, {
        userId: user?.id ?? null,
        eventType: 'login_failed',
        severity: 'warning',
        details: { identifierKnown: Boolean(user) },
      });
      throw unauthorized('invalid_credentials');
    }
    if (user.status !== 'active') throw forbidden('account_suspended');
    if (needsRehash(user.password_hash, this.config.scryptCost)) {
      await repo.updatePasswordHash(this.db, user.id, await hashPassword(password, this.config.scryptCost));
    }
    await repo.touchLogin(this.db, user.id);
    return { userId: user.id, token: await this.createSession(user.id, userAgent) };
  }

  async logout(sessionId: string): Promise<void> {
    await repo.deleteSessionById(this.db, sessionId);
  }

  async changePassword(userId: string, sessionId: string, current: string, next: string): Promise<void> {
    const user = await repo.findUserById(this.db, userId);
    if (!user || !(await verifyPassword(current, user.password_hash))) throw unauthorized('invalid_credentials');
    await repo.updatePasswordHash(this.db, userId, await hashPassword(next, this.config.scryptCost));
    await repo.deleteOtherSessions(this.db, userId, sessionId);
    await insertSecurityEvent(this.db, { userId, eventType: 'password_changed', severity: 'info' });
  }

  /** Supresión de cuenta: borra en cascada todos los datos personales. */
  async deleteAccount(userId: string, password: string): Promise<void> {
    const user = await repo.findUserById(this.db, userId);
    if (!user || !(await verifyPassword(password, user.password_hash))) throw unauthorized('invalid_credentials');
    if (user.role === 'superadmin') throw forbidden('superadmin_cannot_self_delete');
    await repo.deleteUser(this.db, userId);
  }

  async me(userId: string) {
    const row = await repo.findMe(this.db, userId);
    if (!row) return null;
    return {
      id: row.id,
      username: row.username,
      role: row.role,
      createdAt: row.created_at,
      profile: {
        displayName: row.display_name,
        avatar: row.avatar,
        avatarColor: row.avatar_color,
        country: row.country,
        bio: row.bio,
        visibility: row.visibility,
        showStats: row.show_stats,
        xp: row.xp,
        level: GamificationService.describeLevel(row.xp),
        currentStreak: GamificationService.currentStreak(row.current_streak, row.last_activity_date),
        longestStreak: row.longest_streak,
      },
      settings: {
        uiLanguage: row.ui_language,
        exerciseLanguage: row.exercise_language,
        keyboardLayout: row.keyboard_layout,
        theme: row.theme,
        accentColor: row.accent_color,
        fontSize: row.font_size,
        caretStyle: row.caret_style,
        stopOnError: row.stop_on_error,
        showKeyboard: row.show_keyboard,
        soundEnabled: row.sound_enabled,
        testMode: row.test_mode,
        testDuration: row.test_duration,
      },
      unlockedThemes: await this.gamification.unlockedThemes(this.db, userId, row.xp),
    };
  }

  private async createSession(userId: string, userAgent: string | null): Promise<string> {
    const token = randomToken();
    await repo.insertSession(this.db, userId, sha256(token), userAgent, this.config.sessionTtlDays);
    return token;
  }
}
