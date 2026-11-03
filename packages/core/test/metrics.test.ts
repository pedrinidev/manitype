import { describe, expect, it } from 'vitest';
import {
  BACKSPACE,
  CHAR_CORRECTED,
  CHAR_INCORRECT,
  DELETE_WORD,
  TypingSession,
  consistencyOf,
  replay,
  testScore,
  type Keystroke,
} from '../src/index.js';

/** Construye un registro con un intervalo fijo entre pulsaciones. */
function typed(text: string, interval = 200, start = 0): Keystroke[] {
  return [...text].map((k, i) => [start + i * interval, k] as const);
}

describe('TypingSession', () => {
  it('marca caracteres correctos e incorrectos y avanza en modo normal', () => {
    const s = new TypingSession('abc');
    expect(s.apply('a', 0)).toEqual({ type: 'type', pos: 0, correct: true, advanced: true });
    expect(s.apply('x', 100)).toEqual({ type: 'type', pos: 1, correct: false, advanced: true });
    expect(s.position).toBe(2);
    expect(s.status[1]).toBe(CHAR_INCORRECT);
    expect(s.errors).toBe(1);
    expect(s.uncorrectedErrors).toBe(1);
  });

  it('cuenta correcciones cuando un error se borra y se reescribe bien', () => {
    const s = new TypingSession('ab');
    s.apply('a', 0);
    s.apply('x', 100);
    expect(s.finished).toBe(false);
    expect(s.apply('z', 150)).toEqual({ type: 'none' });
    expect(s.typedKeystrokes).toBe(2);
    s.apply(BACKSPACE, 200);
    s.apply('b', 300);
    expect(s.corrections).toBe(1);
    expect(s.backspaces).toBe(1);
    expect(s.errors).toBe(1);
    expect(s.status[1]).toBe(CHAR_CORRECTED);
    expect(s.finished).toBe(true);
  });

  it('cuenta correcciones a mitad de texto', () => {
    const s = new TypingSession('abc');
    s.apply('a', 0);
    s.apply('x', 100);
    s.apply(BACKSPACE, 200);
    s.apply('b', 300);
    expect(s.corrections).toBe(1);
    expect(s.backspaces).toBe(1);
    expect(s.errors).toBe(1);
    expect(s.status[1]).toBe(CHAR_CORRECTED);
    expect(s.finished).toBe(false);
    s.apply('c', 400);
    expect(s.finished).toBe(true);
  });

  it('no avanza tras un error en modo bloquear', () => {
    const s = new TypingSession('ab', { stopOnError: true });
    s.apply('a', 0);
    expect(s.apply('z', 100)).toEqual({ type: 'type', pos: 1, correct: false, advanced: false });
    expect(s.position).toBe(1);
    s.apply('b', 200);
    expect(s.finished).toBe(true);
    expect(s.errors).toBe(1);
    expect(s.corrections).toBe(1);
    expect(s.uncorrectedErrors).toBe(0);
  });

  it('en modo bloquear, el retroceso no borra letras correctas', () => {
    const s = new TypingSession('abc', { stopOnError: true });
    s.apply('a', 0);
    s.apply('b', 100);
    s.apply('x', 200);
    expect(s.apply(BACKSPACE, 300)).toEqual({ type: 'none' });
    expect(s.apply(DELETE_WORD, 350)).toEqual({ type: 'none' });
    expect(s.position).toBe(2);
    expect(s.backspaces).toBe(0);
    s.apply('c', 400);
    expect(s.finished).toBe(true);
    expect(replay('abc', s.log, { stopOnError: true }).metrics.correctChars).toBe(3);
  });

  it('borrar palabra elimina la palabra anterior y los espacios finales', () => {
    const s = new TypingSession('hola mundo bonito');
    for (const [t, k] of typed('hola mun')) s.apply(k, t);
    expect(s.apply(DELETE_WORD, 2000)).toEqual({ type: 'delete', from: 8, to: 5 });
    expect(s.apply(DELETE_WORD, 2100)).toEqual({ type: 'delete', from: 5, to: 0 });
    expect(s.backspaces).toBe(8);
    expect(s.correctChars).toBe(0);
  });

  it('ignora retroceso al inicio y eventos tras terminar', () => {
    const s = new TypingSession('a');
    expect(s.apply(BACKSPACE, 0)).toEqual({ type: 'none' });
    expect(s.backspaces).toBe(0);
    s.apply('a', 10);
    expect(s.apply('b', 20)).toEqual({ type: 'none' });
    expect(s.typedKeystrokes).toBe(1);
  });
});

describe('replay y métricas', () => {
  it('reproduce el ejemplo documentado en docs/metrics.md', () => {
    const log: Keystroke[] = [
      [0, 'a'], [200, 'x'], [400, BACKSPACE], [600, 'b'], [800, ' '], [1000, 'c'], [1200, 'd'],
    ];
    const { metrics } = replay('ab cd', log);
    expect(metrics.typedKeystrokes).toBe(6);
    expect(metrics.errors).toBe(1);
    expect(metrics.correctKeystrokes).toBe(5);
    expect(metrics.backspaces).toBe(1);
    expect(metrics.corrections).toBe(1);
    expect(metrics.correctChars).toBe(5);
    expect(metrics.uncorrectedErrors).toBe(0);
    expect(metrics.elapsedMs).toBe(1200);
    expect(metrics.wpm).toBe(50);
    expect(metrics.rawWpm).toBe(60);
    expect(metrics.cpm).toBe(250);
    expect(metrics.rawCpm).toBe(300);
    expect(metrics.accuracy).toBe(83.33);
    expect(metrics.score).toBe(testScore(50, (5 / 6) * 100));
  });

  it('usa 5 caracteres por palabra: 60 caracteres correctos en 12 s = 60 WPM', () => {
    const text = 'a'.repeat(61);
    const { metrics } = replay(text, typed(text, 200));
    expect(metrics.elapsedMs).toBe(12000);
    expect(metrics.wpm).toBe(61);
    expect(metrics.accuracy).toBe(100);
  });

  it('en modo tiempo descarta pulsaciones posteriores al límite y usa la duración fija', () => {
    const text = 'abcdefghij'.repeat(10);
    const log = typed(text, 100); // 10 pulsaciones por segundo
    const { metrics, session } = replay(text, log, { timeLimitMs: 5000 });
    expect(session.typedKeystrokes).toBe(50);
    expect(metrics.elapsedMs).toBe(5000);
    expect(metrics.wpm).toBe(120); // 50 / 5 / (5/60)
  });

  it('el WPM neto ignora errores no corregidos y el bruto los incluye', () => {
    const { metrics } = replay('aaaa', [[0, 'a'], [1000, 'b'], [2000, 'a'], [3000, 'b']]);
    expect(metrics.correctChars).toBe(2);
    expect(metrics.uncorrectedErrors).toBe(2);
    expect(metrics.wpm).toBe(8); // 2/5/(3/60)
    expect(metrics.rawWpm).toBe(16);
    expect(metrics.accuracy).toBe(50);
  });

  it('devuelve ceros sin pulsaciones útiles', () => {
    const { metrics } = replay('abc', [[0, 'a']]);
    expect(metrics.elapsedMs).toBe(0);
    expect(metrics.wpm).toBe(0);
    expect(metrics.consistency).toBeNull();
  });

  it('genera una línea temporal por segundo', () => {
    const text = 'abcdefghij'.repeat(3);
    const { timeline, metrics } = replay(text, typed(text, 100), { timeLimitMs: 3000 });
    expect(timeline).toHaveLength(3);
    expect(timeline[0]?.raw).toBe(120);
    expect(timeline[2]?.wpm).toBe(metrics.wpm);
  });

  it('recoge estadísticas por tecla, bigrama y palabra', () => {
    const { stats } = replay('casa casa', [[0, 'c'], [100, 'x'], [200, BACKSPACE], [300, 'a'], [400, 's'], [500, 'a'], [600, ' '], [700, 'c'], [800, 'a'], [900, 's'], [1000, 'a']], { collectStats: true });
    expect(stats?.keys.get('a')).toMatchObject({ attempts: 5, errors: 1 });
    expect(stats?.bigrams.get('ca')).toMatchObject({ attempts: 3, errors: 1 });
    expect(stats?.words.get('casa')).toEqual({ attempts: 2, errors: 1 });
  });
});

describe('consistencia', () => {
  it('es 100 con velocidad constante', () => {
    expect(consistencyOf([60, 60, 60])).toBe(100);
  });
  it('baja con velocidad irregular y se acota a [0, 100]', () => {
    expect(consistencyOf([10, 110])).toBeCloseTo(100 * (1 - 50 / 60), 5);
    expect(consistencyOf([0, 0, 300])).toBe(0);
  });
  it('es null con menos de 2 muestras', () => {
    expect(consistencyOf([50])).toBeNull();
  });
});
