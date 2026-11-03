/**
 * Flujo común de una prueba (speed test, práctica, lección o desafío):
 * - Usuario registrado: el servidor emite el texto y valida el resultado.
 * - Invitado: el texto se genera localmente y el resultado se guarda en el navegador.
 * En ambos casos las métricas se calculan con el mismo replay del núcleo.
 */
import { generateText, randomSeed, replay, type LanguageCode, type TestMetrics, type TimelinePoint } from '@manitype/core';
import { addGuestResult, guestPersonalBest } from '../../app/guestData';
import { getState, refreshUser } from '../../app/store';
import type { TypingFinish } from '../../components/typing/TypingBox';
import { ApiError } from '../../lib/api';
import { testsApi, textsApi, type CreateTestRequest } from '../../services/api';
import type { SubmitOutcome } from '../../services/types';

export interface RunConfig extends CreateTestRequest {
  kind: NonNullable<CreateTestRequest['kind']>;
  language: LanguageCode;
  /** Texto fijo (lecciones de invitado). */
  fixedText?: string;
}

export interface PreparedRun {
  config: RunConfig;
  text: string;
  testId: string | null;
  isRanked: boolean;
  durationSeconds: number | null;
  stopOnError: boolean;
}

export interface RunOutcome {
  metrics: TestMetrics;
  timeline: TimelinePoint[];
  official: boolean;
  server: SubmitOutcome | null;
  error: ApiError | null;
  guestRecord: { isNew: boolean; previousWpm: number | null } | null;
}

async function localText(config: RunConfig): Promise<string> {
  if (config.fixedText) return config.fixedText;
  const seed = randomSeed();
  const base = {
    mode: config.mode ?? 'words',
    language: config.language,
    durationSeconds: config.durationSeconds,
    wordCount: config.durationSeconds ? undefined : (config.wordCount ?? 25),
    difficulty: config.difficulty,
    letters: config.letters,
    weakKeys: config.weakKeys,
    customText: config.customText,
    customAsWordList: config.customAsWordList,
  } as const;
  if (base.mode === 'phrases' || base.mode === 'texts') {
    const { texts } = await textsApi.random(config.language, base.mode === 'phrases' ? 'phrase' : 'paragraph', config.durationSeconds ? 30 : 1);
    return generateText({ ...base, sourceTexts: texts.map((t) => t.content) }, seed);
  }
  return generateText(base, seed);
}

export async function prepareRun(config: RunConfig): Promise<PreparedRun> {
  const user = getState().user;
  const stopOnError = config.stopOnError ?? false;
  if (user) {
    const { fixedText: _fixed, ...request } = config;
    const { test } = await testsApi.create(request);
    return { config, text: test.text, testId: test.id, isRanked: test.isRanked, durationSeconds: test.durationSeconds, stopOnError: test.stopOnError };
  }
  const text = await localText(config);
  return { config, text, testId: null, isRanked: false, durationSeconds: config.durationSeconds ?? null, stopOnError };
}

export async function completeRun(prepared: PreparedRun, finish: TypingFinish): Promise<RunOutcome> {
  const timeLimitMs = prepared.durationSeconds ? prepared.durationSeconds * 1000 : undefined;
  const local = replay(prepared.text, finish.log, { stopOnError: prepared.stopOnError, timeLimitMs, collectStats: true });

  if (prepared.testId) {
    try {
      const server = await testsApi.submit(prepared.testId, finish.log);
      void refreshUser().catch(() => undefined);
      return { metrics: server.result, timeline: server.timeline, official: true, server, error: null, guestRecord: null };
    } catch (error) {
      return { metrics: local.metrics, timeline: local.timeline, official: false, server: null, error: error instanceof ApiError ? error : new ApiError(0, 'internal_error'), guestRecord: null };
    }
  }

  const { config } = prepared;
  const previous = config.kind === 'test' ? guestPersonalBest(config.language, config.mode ?? 'words', prepared.durationSeconds) : null;
  if (local.metrics.typedKeystrokes > 0 && local.metrics.elapsedMs > 0) {
    addGuestResult(
      { kind: config.kind, mode: config.mode ?? 'words', language: config.language, durationSeconds: prepared.durationSeconds, metrics: local.metrics },
      local.stats,
    );
  }
  return {
    metrics: local.metrics,
    timeline: local.timeline,
    official: false,
    server: null,
    error: null,
    guestRecord: config.kind === 'test' ? { isNew: previous === null || local.metrics.wpm > previous, previousWpm: previous } : null,
  };
}
