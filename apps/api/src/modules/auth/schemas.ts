import { LANGUAGES } from '@manitype/core';
import { z } from 'zod';

export const USERNAME_PATTERN = /^[A-Za-z0-9_]{3,24}$/;

export const RegisterSchema = z.object({
  username: z.string().trim().regex(USERNAME_PATTERN, 'username_format'),
  email: z.string().trim().toLowerCase().max(254).pipe(z.email('email_format')),
  password: z.string().min(8, 'password_too_short').max(128, 'password_too_long'),
  uiLanguage: z.enum(LANGUAGES).optional(),
  exerciseLanguage: z.enum(LANGUAGES).optional(),
});
export type RegisterInput = z.infer<typeof RegisterSchema>;

export const LoginSchema = z.object({
  identifier: z.string().trim().min(3).max(254),
  password: z.string().min(1).max(128),
});

export const ChangePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: z.string().min(8, 'password_too_short').max(128, 'password_too_long'),
});

export const DeleteAccountSchema = z.object({
  password: z.string().min(1).max(128),
});
