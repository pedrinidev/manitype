import { LANGUAGES, LAYOUT_IDS, MAX_CUSTOM_DURATION, MIN_CUSTOM_DURATION, TEST_MODES } from '@manitype/core';
import { z } from 'zod';
import { AVATARS } from '../auth/service.js';

const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'color_format');
/** Texto visible sin caracteres de control. */
const plainText = (max: number) => z.string().trim().max(max).regex(/^[^\p{C}]*$/u, 'invalid_characters');

export const UpdateProfileSchema = z
  .object({
    displayName: plainText(40).min(1),
    avatar: z.enum(AVATARS),
    avatarColor: hexColor,
    country: z.string().regex(/^[A-Z]{2}$/).nullable(),
    bio: plainText(160),
    visibility: z.enum(['public', 'private']),
    showStats: z.boolean(),
  })
  .partial()
  .strict();
export type UpdateProfileInput = z.infer<typeof UpdateProfileSchema>;

export const UpdateSettingsSchema = z
  .object({
    uiLanguage: z.enum(LANGUAGES),
    exerciseLanguage: z.enum(LANGUAGES),
    keyboardLayout: z.enum(LAYOUT_IDS),
    theme: z.string().min(1).max(24),
    accentColor: hexColor.nullable(),
    fontSize: z.number().int().min(16).max(48),
    caretStyle: z.enum(['line', 'block', 'underline']),
    stopOnError: z.boolean(),
    showKeyboard: z.boolean(),
    soundEnabled: z.boolean(),
    testMode: z.enum(TEST_MODES),
    testDuration: z.number().int().min(MIN_CUSTOM_DURATION).max(MAX_CUSTOM_DURATION),
  })
  .partial()
  .strict();
export type UpdateSettingsInput = z.infer<typeof UpdateSettingsSchema>;
