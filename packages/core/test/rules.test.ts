import { describe, expect, it } from 'vitest';
import {
  BACKSPACE,
  WORDLISTS,
  activeStreak,
  analyzeTraining,
  certificateCategory,
  checkLogShape,
  evaluateLesson,
  fingerFor,
  generateText,
  isAchievementRule,
  levelFromXp,
  levelProgress,
  nextRallyLevel,
  normalizeGuestName,
  rallyRivalWpm,
  rallyScore,
  comboMultiplier,
  iceCreamLevel,
  scoopPoints,
  kiteWordPoints,
  kitesInWave,
  isRallyDistance,
  GAME_LIMITS,
  levelMultiplier,
  replay,
  ruleMet,
  emptySnapshot,
  sanitizeText,
  strokesFor,
  tierForWpm,
  updateStreak,
  validateGameResult,
  validateResult,
  wordsForDuration,
  xpForLevel,
  xpForTest,
  type Keystroke,
} from '../src/index.js';

describe('generador de textos', () => {
  it('es determinista con la misma semilla', () => {
    const config = { mode: 'words' as const, language: 'es' as const, wordCount: 30 };
    expect(generateText(config, 42)).toBe(generateText(config, 42));
    expect(generateText(config, 42)).not.toBe(generateText(config, 43));
  });

  it('respeta el número de palabras y no deja espacios extremos', () => {
    const text = generateText({ mode: 'words', language: 'en', wordCount: 25 }, 7);
    expect(text.split(' ')).toHaveLength(25);
    expect(text).toBe(text.trim());
  });

  it('genera texto suficiente para el modo tiempo', () => {
    const text = generateText({ mode: 'words', language: 'es', durationSeconds: 60 }, 1);
    expect(text.split(' ').length).toBe(wordsForDuration(60));
  });

  it('modo números solo contiene dígitos y separadores', () => {
    const text = generateText({ mode: 'numbers', language: 'es', wordCount: 50 }, 3);
    expect(text).toMatch(/^[0-9, ]+$/);
  });

  it('modo puntuación en español usa signos de apertura', () => {
    const text = generateText({ mode: 'punctuation', language: 'es', wordCount: 200 }, 11);
    expect(text).toMatch(/[.?!]/);
    expect(text.includes('?') ? text.includes('¿') : true).toBe(true);
  });

  it('modo letras solo usa las letras permitidas', () => {
    const text = generateText({ mode: 'letters', language: 'es', wordCount: 40, letters: 'asdfjklñ' }, 5);
    expect(text).toMatch(/^[asdfjklñ ]+$/);
  });

  it('modo personalizado sanea y repite en modo tiempo', () => {
    expect(generateText({ mode: 'custom', language: 'es', customText: '  hola\n\t“mundo”  ' }, 1)).toBe('hola "mundo"');
    const timed = generateText({ mode: 'custom', language: 'es', customText: 'abc', durationSeconds: 15 }, 1);
    expect(timed.length).toBeGreaterThan(100);
  });

  it('modo frases combina textos fuente', () => {
    const text = generateText({ mode: 'phrases', language: 'es', sourceTexts: ['Uno dos.', 'Tres cuatro.'] }, 9);
    expect(['Uno dos.', 'Tres cuatro.']).toContain(text);
  });

  it('sanitizeText corta en límite de palabra', () => {
    expect(sanitizeText('uno dos tres cuatro', 10)).toBe('uno dos');
  });

  it('las listas de palabras no tienen duplicados ni mayúsculas', () => {
    for (const list of Object.values(WORDLISTS)) {
      expect(new Set(list).size).toBe(list.length);
      expect(list.every((w) => w === w.toLowerCase())).toBe(true);
      expect(list.length).toBeGreaterThan(300);
    }
  });
});

describe('distribuciones de teclado', () => {
  it('resuelve teclas y dedos en español', () => {
    expect(strokesFor('es-qwerty', 'ñ')).toEqual([{ keyId: 'Semicolon', shift: false, altGr: false }]);
    expect(strokesFor('es-qwerty', '¿')).toEqual([{ keyId: 'Equal', shift: true, altGr: false }]);
    expect(strokesFor('es-qwerty', '@')).toEqual([{ keyId: 'Digit2', shift: false, altGr: true }]);
    expect(fingerFor('es-qwerty', 'f')).toBe('li');
    expect(fingerFor('es-qwerty', ' ')).toBe('th');
  });

  it('compone vocales acentuadas con tecla muerta', () => {
    const strokes = strokesFor('es-qwerty', 'á');
    expect(strokes.map((s) => s.keyId)).toEqual(['Quote', 'KeyA']);
    expect(strokesFor('es-qwerty', 'Ü').map((s) => s.shift)).toEqual([true, true]);
  });

  it('diferencia símbolos entre distribuciones', () => {
    expect(strokesFor('en-qwerty', '@')).toEqual([{ keyId: 'Digit2', shift: true, altGr: false }]);
    expect(strokesFor('en-qwerty', 'ñ')).toEqual([]);
    expect(fingerFor('en-qwerty', ';')).toBe('rp');
  });
});

describe('progresión', () => {
  it('calcula niveles a partir de XP', () => {
    expect(levelFromXp(0)).toBe(1);
    expect(levelFromXp(24)).toBe(1);
    expect(levelFromXp(25)).toBe(2);
    expect(levelFromXp(xpForLevel(10))).toBe(10);
    expect(levelProgress(50).progress).toBeCloseTo((50 - 25) / (100 - 25));
  });

  it('XP de prueba pondera precisión y tiene tope', () => {
    expect(xpForTest(250, 100)).toBe(50);
    expect(xpForTest(250, 90)).toBe(41);
    expect(xpForTest(100000, 100)).toBe(300);
  });

  it('clasifica rangos de habilidad', () => {
    expect(tierForWpm(10)).toBe('beginner');
    expect(tierForWpm(20)).toBe('basic');
    expect(tierForWpm(54.9)).toBe('intermediate');
    expect(tierForWpm(80)).toBe('expert');
  });

  it('actualiza rachas por días consecutivos', () => {
    let s = { current: 0, longest: 0, lastActivityDay: null as string | null };
    s = updateStreak(s, '2026-01-01');
    s = updateStreak(s, '2026-01-02');
    s = updateStreak(s, '2026-01-02');
    expect(s).toEqual({ current: 2, longest: 2, lastActivityDay: '2026-01-02' });
    s = updateStreak(s, '2026-01-05');
    expect(s.current).toBe(1);
    expect(s.longest).toBe(2);
    expect(activeStreak(s, '2026-01-06')).toBe(1);
    expect(activeStreak(s, '2026-01-07')).toBe(0);
  });

  it('asigna categoría de certificado según WPM y precisión', () => {
    expect(certificateCategory(85, 96)).toBe('expert');
    expect(certificateCategory(85, 93)).toBe('intermediate');
    expect(certificateCategory(19, 99)).toBeNull();
  });

  it('evalúa reglas de logros', () => {
    const snapshot = { ...emptySnapshot(), bestWpm: 52, wordsTyped: 1200, gameBest: { 'typing-rally': 900 } };
    expect(ruleMet({ type: 'wpm', value: 50 }, snapshot)).toBe(true);
    expect(ruleMet({ type: 'wpm', value: 80 }, snapshot)).toBe(false);
    expect(ruleMet({ type: 'words_typed', value: 1000 }, snapshot)).toBe(true);
    expect(ruleMet({ type: 'game_score', game: 'typing-rally', value: 1000 }, snapshot)).toBe(false);
    expect(isAchievementRule({ type: 'wpm', value: 30 })).toBe(true);
    expect(isAchievementRule({ type: 'hack', value: 1 })).toBe(false);
  });

  it('evalúa lecciones con estrellas', () => {
    expect(evaluateLesson(10, 80, { targetWpm: 15, minAccuracy: 90 })).toMatchObject({ passed: false, stars: 0 });
    expect(evaluateLesson(10, 92, { targetWpm: 15, minAccuracy: 90 })).toMatchObject({ stars: 1, recommendation: 'practice_speed' });
    expect(evaluateLesson(16, 92, { targetWpm: 15, minAccuracy: 90 })).toMatchObject({ stars: 2 });
    expect(evaluateLesson(16, 96, { targetWpm: 15, minAccuracy: 90 })).toMatchObject({ stars: 3 });
  });
});

describe('entrenamiento inteligente', () => {
  it('pide más datos con pocas pruebas', () => {
    const report = analyzeTraining({ keys: [], bigrams: [], words: [], recent: [] });
    expect(report.recommendations[0]?.code).toBe('more_data');
    expect(report.trend).toBe('insufficient');
  });

  it('detecta teclas débiles y explica la tasa de error', () => {
    const keys = [
      { item: 'a', attempts: 200, errors: 4 },
      { item: 'e', attempts: 200, errors: 4 },
      { item: 'ñ', attempts: 40, errors: 10 },
    ];
    const recent = Array.from({ length: 6 }, (_, i) => ({ wpm: 40 + i, accuracy: 95, createdAt: '2026-01-01' }));
    const report = analyzeTraining({ keys, bigrams: [], words: [], recent });
    expect(report.weakKeys.map((k) => k.item)).toEqual(['ñ']);
    const rec = report.recommendations.find((r) => r.code === 'practice_weak_keys');
    expect(rec?.params.rate).toBe(25);
    expect(rec?.action).toEqual({ type: 'practice', mode: 'weak', keys: ['ñ'] });
    expect(report.trend).toBe('down');
  });

  it('recomienda subir de nivel con 5 pruebas consistentes', () => {
    const recent = Array.from({ length: 5 }, () => ({ wpm: 33, accuracy: 97, createdAt: '2026-01-01' }));
    const report = analyzeTraining({ keys: [], bigrams: [], words: [], recent });
    expect(report.tier).toBe('basic');
    expect(report.advance).toEqual({ ready: true, next: 'intermediate', requiredWpm: 35 });
    expect(report.goals).toEqual({ wpm: 40, accuracy: 98 });
  });
});

describe('antitrampas', () => {
  const human = (n: number): Keystroke[] => Array.from({ length: n }, (_, i) => [i * 180 + (i % 3) * 20, 'a'] as const);

  it('valida la forma del registro', () => {
    expect(checkLogShape([[0, 'a'], [10, BACKSPACE]])).toBe(true);
    expect(checkLogShape([[5, 'a']])).toBe(false);
    expect(checkLogShape([[0, 'a'], [-1, 'b']])).toBe(false);
    expect(checkLogShape([[0, 'a'], [10, '\n']])).toBe(false);
    expect(checkLogShape([[0, 'abc']])).toBe(false);
    expect(checkLogShape('x')).toBe(false);
  });

  it('acepta un ritmo humano', () => {
    const log = human(100);
    const { metrics } = replay('a'.repeat(100), log);
    expect(validateResult({ metrics, log, serverElapsedMs: metrics.elapsedMs + 3000 }).status).toBe('valid');
  });

  it('rechaza intervalos inhumanos y desajustes de tiempo', () => {
    const fast: Keystroke[] = Array.from({ length: 100 }, (_, i) => [i * 5, 'a'] as const);
    const { metrics } = replay('a'.repeat(100), fast);
    const outcome = validateResult({ metrics, log: fast });
    expect(outcome.status).toBe('rejected');
    expect(outcome.flags).toContain('impossible_speed');

    const log = human(100);
    const replayed = replay('a'.repeat(100), log).metrics;
    expect(validateResult({ metrics: replayed, log, serverElapsedMs: 1000 }).flags).toContain('time_mismatch');
  });

  it('marca ritmos robóticos', () => {
    const robot: Keystroke[] = Array.from({ length: 60 }, (_, i) => [i * 100, 'a'] as const);
    const { metrics } = replay('a'.repeat(60), robot);
    expect(validateResult({ metrics, log: robot })).toEqual({ status: 'flagged', flags: ['robotic_rhythm'] });
  });

  it('valida la plausibilidad de juegos', () => {
    const ok = { score: 500, durationMs: 60000, wordsTyped: 20, charsTyped: 100, wpm: 40, accuracy: 95, levelReached: 2 };
    expect(validateGameResult(ok).status).toBe('valid');
    expect(validateGameResult({ ...ok, score: 999999 }).flags).toContain('impossible_score');
    expect(validateGameResult({ ...ok, wpm: 400 }).status).toBe('rejected');
  });
});

describe('Typing Rally', () => {
  it('escala los rivales con el nivel', () => {
    expect(rallyRivalWpm(1)).toEqual([13, 15, 17]);
    expect(rallyRivalWpm(5)).toEqual([40, 47, 54]);
    expect(rallyRivalWpm(99)).toEqual(rallyRivalWpm(10));
  });

  it('puntúa por caracteres, puesto, nivel y precisión', () => {
    expect(rallyScore(100, 100, 1, 1)).toBe(1500);
    expect(rallyScore(100, 100, 4, 1)).toBe(1000);
    expect(rallyScore(100, 90, 4, 1)).toBe(810);
    expect(rallyScore(100, 100, 1, 5)).toBe(3000);
    // Siempre dentro del límite de plausibilidad del servidor.
    for (const level of [1, 5, 10]) {
      expect(rallyScore(200, 100, 1, level)).toBeLessThanOrEqual(200 * GAME_LIMITS.maxPointsPerChar * levelMultiplier(level));
      const result = { score: rallyScore(200, 100, 1, level), durationMs: 60000, wordsTyped: 40, charsTyped: 200, wpm: 40, accuracy: 100, levelReached: level };
      expect(validateGameResult(result).status).toBe('valid');
    }
  });

  it('sube al ganar y baja al quedar último', () => {
    expect(nextRallyLevel(3, 1)).toBe(4);
    expect(nextRallyLevel(3, 2)).toBe(3);
    expect(nextRallyLevel(3, 4)).toBe(2);
    expect(nextRallyLevel(1, 4)).toBe(1);
    expect(nextRallyLevel(10, 1)).toBe(10);
  });
});

describe('Cometas de Palabras', () => {
  it('puntúa por letras, oleada y combo dentro del límite del servidor', () => {
    expect(kitesInWave(1)).toBe(6);
    expect(kitesInWave(4)).toBe(12);
    expect(comboMultiplier(0)).toBe(1);
    expect(comboMultiplier(4)).toBeCloseTo(1.2);
    expect(comboMultiplier(50)).toBe(1.5);
    expect(kiteWordPoints('casa', 1, 0)).toBe(40);
    expect(kiteWordPoints('casa', 3, 10)).toBe(90);
    // Peor caso: combo máximo en todas las palabras.
    const result = { score: kiteWordPoints('palabra', 6, 99) * 20, durationMs: 90000, wordsTyped: 20, charsTyped: 140, wpm: 19, accuracy: 100, levelReached: 6 };
    expect(validateGameResult(result).status).toBe('valid');
  });

  it('reconoce las distancias de Typing Rally', () => {
    expect(isRallyDistance('long')).toBe(true);
    expect(isRallyDistance('toString')).toBe(false);
  });
});

describe('Heladería de Palabras', () => {
  it('sube de nivel cada 8 clientes servidos', () => {
    expect(iceCreamLevel(0)).toBe(1);
    expect(iceCreamLevel(7)).toBe(1);
    expect(iceCreamLevel(8)).toBe(2);
    expect(iceCreamLevel(25)).toBe(4);
  });

  it('da propina por letras, nivel, racha y rapidez dentro del límite del servidor', () => {
    expect(scoopPoints('fresa', 1, 0, false)).toBe(50);
    expect(scoopPoints('fresa', 1, 0, true)).toBe(63);
    expect(scoopPoints('fresa', 2, 10, true)).toBe(117);
    const worst = scoopPoints('vainilla', 9, 99, true);
    const result = { score: worst * 30, durationMs: 150000, wordsTyped: 30, charsTyped: 240, wpm: 19, accuracy: 100, levelReached: 9 };
    expect(validateGameResult(result).status).toBe('valid');
  });
});

describe('apodos de invitado', () => {
  it('normaliza y valida', () => {
    expect(normalizeGuestName('  Ana   López ')).toBe('Ana López');
    expect(normalizeGuestName('Piloto_7')).toBe('Piloto_7');
    expect(normalizeGuestName('ab')).toBeNull();
    expect(normalizeGuestName('x'.repeat(21))).toBeNull();
    expect(normalizeGuestName('<script>')).toBeNull();
    expect(normalizeGuestName('ana\u200b')).toBeNull();
    expect(normalizeGuestName('-ana')).toBeNull();
    expect(normalizeGuestName(42)).toBeNull();
  });
});
