import { LANGUAGES, LAYOUT_IDS, MAX_CUSTOM_DURATION, MAX_CUSTOM_TEXT_LENGTH, MAX_WORD_COUNT, MIN_CUSTOM_DURATION, TEST_MODES } from '@manitype/core';
import { z } from 'zod';

export const CreateTestSchema = z
  .object({
    kind: z.enum(['test', 'practice', 'lesson', 'challenge']).default('test'),
    mode: z.enum(TEST_MODES).default('words'),
    language: z.enum(LANGUAGES).default('es'),
    layout: z.enum(LAYOUT_IDS).optional(),
    durationSeconds: z.number().int().min(MIN_CUSTOM_DURATION).max(MAX_CUSTOM_DURATION).optional(),
    wordCount: z.number().int().min(1).max(MAX_WORD_COUNT).optional(),
    difficulty: z.enum(['easy', 'normal', 'hard']).optional(),
    letters: z.string().max(64).optional(),
    weakKeys: z.array(z.string().min(1).max(2)).max(20).optional(),
    customText: z.string().max(MAX_CUSTOM_TEXT_LENGTH * 2).optional(),
    customAsWordList: z.boolean().optional(),
    stopOnError: z.boolean().default(false),
    exerciseId: z.number().int().positive().optional(),
    challengeId: z.uuid().optional(),
  })
  .strict()
  .refine((v) => v.kind !== 'lesson' || v.exerciseId !== undefined, { message: 'exercise_required', path: ['exerciseId'] })
  .refine((v) => v.kind !== 'challenge' || v.challengeId !== undefined, { message: 'challenge_required', path: ['challengeId'] })
  .refine((v) => v.mode !== 'custom' || v.kind === 'lesson' || Boolean(v.customText?.trim()), { message: 'custom_text_required', path: ['customText'] });
export type CreateTestInput = z.infer<typeof CreateTestSchema>;

/** El registro se valida con checkLogShape() del núcleo (más rápido que zod para miles de eventos). */
export const SubmitResultSchema = z.object({ log: z.array(z.unknown()).min(1).max(20000) }).strict();

export const ResultsQuery = z.object({
  kind: z.enum(['test', 'practice', 'lesson', 'challenge', 'race']).optional(),
  mode: z.enum(TEST_MODES).optional(),
  language: z.enum(LANGUAGES).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().min(0).max(100000).default(0),
});
export type ResultsFilter = z.infer<typeof ResultsQuery>;
