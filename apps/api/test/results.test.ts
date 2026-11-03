import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { Client, createTestApp, humanLog, loginAdmin, registerUser, type TestContext } from './helpers.js';

let ctx: TestContext;
beforeAll(async () => {
  ctx = await createTestApp();
});
afterAll(async () => ctx.close());
afterEach(() => vi.useRealTimers());

/** Simula que ha pasado tiempo real en el servidor desde que se emitió la prueba. */
function advanceServerClock(ms: number) {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(Date.now() + ms));
}

async function issue(client: Awaited<ReturnType<typeof registerUser>>['client'], body: Record<string, unknown>) {
  const res = await client.post('/api/v1/tests', body);
  expect(res.statusCode, res.body).toBe(201);
  return res.json().test as { id: string; text: string; isRanked: boolean; durationSeconds: number | null };
}

describe('pruebas verificadas por el servidor', () => {
  it('emite una prueba clasificatoria y calcula el resultado oficial por replay', async () => {
    const { client } = await registerUser(ctx.app);
    const test = await issue(client, { kind: 'test', mode: 'words', language: 'es', durationSeconds: 15 });
    expect(test.isRanked).toBe(true);
    expect(test.text.split(' ').length).toBeGreaterThanOrEqual(40);

    const log = humanLog(test.text.slice(0, 80), 150);
    advanceServerClock(20_000);
    const res = await client.post(`/api/v1/tests/${test.id}/result`, { log });
    expect(res.statusCode, res.body).toBe(200);
    const body = res.json();
    expect(body.result).toMatchObject({ status: 'valid', isRanked: true, correctChars: 80, errors: 0, accuracy: 100, elapsedMs: 15000, wpm: 64 });
    expect(body.result.xpAwarded).toBe(16);
    expect(body.timeline.length).toBe(15);
    expect(body.personalRecord).toEqual({ category: 'time:15', isNew: true, previousWpm: null });
    const codes = body.progress.achievements.map((a: { code: string }) => a.code);
    expect(codes).toEqual(expect.arrayContaining(['first_test', 'wpm_30', 'wpm_50']));
    expect(body.progress.streak).toBe(1);

    // Uso único de la sesión.
    const again = await client.post(`/api/v1/tests/${test.id}/result`, { log });
    expect(again.statusCode).toBe(409);
  });

  it('ignora las métricas del cliente: cuenta errores y correcciones reales', async () => {
    const { client } = await registerUser(ctx.app);
    const test = await issue(client, { kind: 'practice', mode: 'words', language: 'en', wordCount: 5 });
    const log = humanLog(test.text, 150, [1, 3]);
    advanceServerClock(60_000);
    const res = await client.post(`/api/v1/tests/${test.id}/result`, { log, wpm: 999 });
    expect(res.statusCode).toBe(400); // propiedades extra rechazadas (strict)
    const ok = await client.post(`/api/v1/tests/${test.id}/result`, { log });
    expect(ok.json().result).toMatchObject({ errors: 2, corrections: 2, backspaces: 2, uncorrectedErrors: 0, isRanked: false });
    expect(ok.json().result.accuracy).toBeLessThan(100);
  });

  it('rechaza registros malformados', async () => {
    const { client } = await registerUser(ctx.app);
    const test = await issue(client, { mode: 'words', language: 'es', wordCount: 5 });
    const res = await client.post(`/api/v1/tests/${test.id}/result`, { log: [[5, 'a'], [3, 'b']] });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe('invalid_log');
  });

  it('rechaza ritmos inhumanos y lo registra como evento de seguridad', async () => {
    const { client, id } = await registerUser(ctx.app);
    const test = await issue(client, { mode: 'words', language: 'es', durationSeconds: 15 });
    const log = [...test.text.slice(0, 200)].map((k, i) => [i * 5, k]);
    advanceServerClock(20_000);
    const res = await client.post(`/api/v1/tests/${test.id}/result`, { log });
    expect(res.statusCode).toBe(422);
    expect(res.json().error).toMatchObject({ code: 'result_rejected' });
    expect(res.json().error.details).toContain('inhuman_intervals');
    vi.useRealTimers();
    const { rows } = await ctx.db.query<{ status: string }>('SELECT status FROM typing_tests WHERE id = $1', [test.id]);
    expect(rows[0]?.status).toBe('rejected');
    const events = await ctx.db.query(`SELECT 1 FROM security_events WHERE user_id = $1 AND event_type = 'result_rejected'`, [id]);
    expect(events.rows).toHaveLength(1);
  });

  it('rechaza resultados más rápidos que el tiempo real transcurrido en el servidor', async () => {
    const { client } = await registerUser(ctx.app);
    const test = await issue(client, { mode: 'words', language: 'es', wordCount: 10 });
    const res = await client.post(`/api/v1/tests/${test.id}/result`, { log: humanLog(test.text, 200) });
    expect(res.statusCode).toBe(422);
    expect(res.json().error.details).toContain('time_mismatch');
  });

  it('exige completar las pruebas por palabras', async () => {
    const { client } = await registerUser(ctx.app);
    const test = await issue(client, { mode: 'words', language: 'es', wordCount: 10 });
    advanceServerClock(60_000);
    const res = await client.post(`/api/v1/tests/${test.id}/result`, { log: humanLog(test.text.slice(0, 5), 200) });
    expect(res.json().error.code).toBe('test_incomplete');
  });

  it('impide enviar resultados de pruebas de otro usuario', async () => {
    const owner = await registerUser(ctx.app);
    const intruder = await registerUser(ctx.app);
    const test = await issue(owner.client, { mode: 'words', language: 'es', wordCount: 3 });
    advanceServerClock(60_000);
    const res = await intruder.client.post(`/api/v1/tests/${test.id}/result`, { log: humanLog(test.text) });
    expect(res.statusCode).toBe(404);
  });

  it('genera textos de los distintos modos', async () => {
    const { client } = await registerUser(ctx.app);
    for (const mode of ['numbers', 'punctuation', 'symbols', 'combos', 'phrases', 'texts']) {
      const test = await issue(client, { kind: 'practice', mode, language: 'es', wordCount: 10 });
      expect(test.text.length, mode).toBeGreaterThan(5);
    }
    const letters = await issue(client, { kind: 'practice', mode: 'letters', language: 'es', letters: 'asdf', wordCount: 10 });
    expect(letters.text).toMatch(/^[asdf ]+$/);
    const custom = await issue(client, { kind: 'practice', mode: 'custom', language: 'es', customText: '<b>hola</b>\nmundo' });
    expect(custom.text).toBe('<b>hola</b> mundo');
    const missing = await client.post('/api/v1/tests', { kind: 'practice', mode: 'custom', language: 'es' });
    expect(missing.statusCode).toBe(400);
  });
});

describe('estadísticas e inteligencia de entrenamiento', () => {
  it('agrega estadísticas reales, evolución y recomendaciones', async () => {
    const { client } = await registerUser(ctx.app);
    for (let i = 0; i < 3; i++) {
      const test = await issue(client, { kind: 'practice', mode: 'words', language: 'es', wordCount: 14 });
      vi.useRealTimers();
      advanceServerClock(60_000 * (i + 1));
      const res = await client.post(`/api/v1/tests/${test.id}/result`, { log: humanLog(test.text, 180, [2]) });
      expect(res.statusCode, res.body).toBe(200);
      vi.useRealTimers();
    }
    const summary = (await client.get('/api/v1/me/stats/summary?language=es')).json().summary;
    expect(summary.tests).toBe(3);
    expect(summary.errors).toBe(3);
    expect(summary.byKind).toEqual([expect.objectContaining({ key: 'practice', tests: 3 })]);

    const evolution = (await client.get('/api/v1/me/stats/evolution?granularity=day')).json();
    expect(evolution.points).toHaveLength(1);
    expect(evolution.points[0].tests).toBe(3);

    const keys = (await client.get('/api/v1/me/stats/keys?language=es')).json().keys;
    expect(keys.length).toBeGreaterThan(3);
    expect(keys.reduce((acc: number, k: { errors: number }) => acc + k.errors, 0)).toBe(3);

    const report = (await client.get('/api/v1/me/training?language=es')).json().report;
    expect(report.sampleSize).toBe(3);
    expect(report.goals.wpm).toBeGreaterThan(0);

    const filtered = (await client.get('/api/v1/me/stats/summary?language=en')).json().summary;
    expect(filtered.tests).toBe(0);
    expect((await client.get('/api/v1/me/stats/summary?from=no-date')).statusCode).toBe(400);
  });
});

describe('rankings y récords', () => {
  it('ordena por resultados reales, separa idiomas y excluye marcados', async () => {
    const slow = await registerUser(ctx.app, 'ranking_slow');
    const fast = await registerUser(ctx.app, 'ranking_fast');
    const cheater = await registerUser(ctx.app, 'ranking_flag');
    await fast.client.patch('/api/v1/me/profile', { country: 'MX', visibility: 'private' });

    const play = async (client: typeof slow.client, chars: number, interval: number, language = 'en') => {
      const test = await issue(client, { mode: 'words', language, durationSeconds: 15 });
      vi.useRealTimers();
      advanceServerClock(20_000);
      const res = await client.post(`/api/v1/tests/${test.id}/result`, { log: humanLog(test.text.slice(0, chars), interval) });
      vi.useRealTimers();
      return res.json();
    };
    expect((await play(slow.client, 60, 200)).result.wpm).toBe(48);
    expect((await play(fast.client, 100, 140)).result.wpm).toBe(80);
    const flagged = await play(cheater.client, 287, 50);
    expect(flagged.result.status).toBe('flagged');
    expect(flagged.result.isRanked).toBe(false);

    const board = (await slow.client.get('/api/v1/leaderboards?type=speed&language=en&duration=15&period=all')).json().leaderboard;
    const names = board.entries.map((e: { username: string }) => e.username);
    expect(names.indexOf('ranking_fast')).toBeLessThan(names.indexOf('ranking_slow'));
    expect(names).not.toContain('ranking_flag');
    const fastEntry = board.entries.find((e: { username: string }) => e.username === 'ranking_fast');
    expect(fastEntry).toMatchObject({ value: 80, country: null, profilePublic: false });
    expect(board.me.username).toBe('ranking_slow');

    const spanish = (await slow.client.get('/api/v1/leaderboards?type=speed&language=es&duration=15')).json().leaderboard;
    expect(spanish.entries.map((e: { username: string }) => e.username)).not.toContain('ranking_fast');

    const weekly = (await slow.client.get('/api/v1/leaderboards?type=score&language=en&duration=15&period=weekly')).json().leaderboard;
    expect(weekly.entries[0].username).toBe('ranking_fast');

    const records = (await slow.client.get('/api/v1/records?language=en')).json().records;
    expect(records['15'][0].username).toBe('ranking_fast');

    // La moderación aprueba el resultado marcado y entra al ranking.
    const admin = await loginAdmin(ctx.app);
    const reports = (await admin.get('/api/v1/admin/reports/results')).json().items;
    const report = reports.find((r: { username: string }) => r.username === 'ranking_flag');
    expect(report.flags).toContain('extreme_speed');
    expect((await admin.post(`/api/v1/admin/reports/results/${report.id}`, { decision: 'approve' })).statusCode).toBe(204);
    const after = (await slow.client.get('/api/v1/leaderboards?type=speed&language=en&duration=15')).json().leaderboard;
    expect(after.entries[0].username).toBe('ranking_flag');

    expect((await slow.client.get('/api/v1/leaderboards?duration=45')).statusCode).toBe(400);
  });
});

describe('academia', () => {
  it('evalúa ejercicios, guarda progreso y completa lecciones', async () => {
    const { client } = await registerUser(ctx.app);
    const course = (await client.get('/api/v1/courses/mecanografia-es')).json().course;
    expect(course.lessons.length).toBe(30);
    const first = course.lessons[0];
    const lesson = (await client.get(`/api/v1/lessons/${first.id}`)).json().lesson;
    expect(lesson.exercises.length).toBe(1);
    const exercise = lesson.exercises[0];

    const test = await issue(client, { kind: 'lesson', exerciseId: exercise.id, stopOnError: true });
    expect(test.text).toBe(exercise.content);
    advanceServerClock(120_000);
    const res = await client.post(`/api/v1/tests/${test.id}/result`, { log: humanLog(exercise.content, 300) });
    expect(res.statusCode, res.body).toBe(200);
    const body = res.json();
    expect(body.lesson).toMatchObject({ lessonCompleted: true, exercisesCompleted: 1, exerciseCount: 1, lessonStars: 3, bonusXp: 35 });
    expect(body.lesson.evaluation).toEqual({ passed: true, stars: 3, recommendation: 'excellent' });
    expect(body.lesson.nextLessonId).toBe(course.lessons[1].id);
    expect(body.progress.achievements.map((a: { code: string }) => a.code)).toContain('lesson_first');

    vi.useRealTimers();
    const updated = (await client.get('/api/v1/courses/mecanografia-es')).json().course;
    expect(updated.lessons[0].progress).toMatchObject({ status: 'completed', stars: 3, attempts: 1 });
    const courses = (await client.get('/api/v1/courses?language=es')).json().courses;
    expect(courses[0].completedLessons).toBe(1);
  });

  it('permite el acceso a invitados sin progreso', async () => {
    const res = await ctx.app.inject({ method: 'GET', url: '/api/v1/courses/touch-typing-en' });
    expect(res.json().course.lessons[0].progress).toBeNull();
  });
});

describe('desafíos', () => {
  it('crea desafíos del periodo y registra intentos', async () => {
    const { client, username } = await registerUser(ctx.app);
    const list = (await client.get('/api/v1/challenges?language=es')).json().challenges;
    expect(list.map((c: { period: string }) => c.period)).toEqual(['daily', 'weekly', 'monthly']);
    const daily = list[0];

    const test = await issue(client, { kind: 'challenge', challengeId: daily.id });
    expect(test.durationSeconds).toBe(30);
    const second = await issue(client, { kind: 'challenge', challengeId: daily.id });
    expect(second.text).toBe(test.text); // mismo texto para todos

    advanceServerClock(40_000);
    const res = await client.post(`/api/v1/tests/${test.id}/result`, { log: humanLog(test.text.slice(0, 120), 200) });
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json().challenge).toMatchObject({ attempts: 1, improved: true, goalMet: true, newlyCompleted: true, xpReward: 50 });
    vi.useRealTimers();

    const detail = (await client.get(`/api/v1/challenges/${daily.id}`)).json().challenge;
    expect(detail.leaderboard[0].username).toBe(username);
    expect(detail.myResult.completed).toBe(true);
    // Los invitados ven el desafío con su texto (juegan en el navegador, sin ranking).
    const guestView = (await new Client(ctx.app).get(`/api/v1/challenges/${daily.id}`)).json().challenge;
    expect(guestView.text).toBe(test.text);
    expect(guestView.myResult).toBeNull();
  });
});

describe('videojuegos', () => {
  it('guarda resultados plausibles, récords y ranking', async () => {
    const { client, username } = await registerUser(ctx.app);
    const games = (await client.get('/api/v1/games')).json().games;
    expect(games.map((g: { slug: string }) => g.slug)).toEqual(['typing-rally', 'word-kites', 'ice-cream-shop']);
    const result = { language: 'es', score: 900, durationMs: 60000, wordsTyped: 30, charsTyped: 150, wpm: 30, accuracy: 96, levelReached: 3 };
    const first = await client.post('/api/v1/games/typing-rally/results', result);
    expect(first.statusCode, first.body).toBe(201);
    expect(first.json()).toMatchObject({ isRecord: true, previousBest: null });
    expect(first.json().progress.achievements.map((a: { code: string }) => a.code)).toContain('game_first');
    const lower = await client.post('/api/v1/games/typing-rally/results', { ...result, score: 400 });
    expect(lower.json()).toMatchObject({ isRecord: false, previousBest: 900 });

    const cheat = await client.post('/api/v1/games/typing-rally/results', { ...result, score: 9_000_000 });
    expect(cheat.statusCode).toBe(422);

    const board = (await client.get('/api/v1/games/typing-rally/leaderboard')).json().leaderboard;
    expect(board.entries[0]).toMatchObject({ username, score: 900 });
    expect((await client.post('/api/v1/games/unknown/results', result)).statusCode).toBe(404);
    // Una partida sin puntos nunca es récord.
    const { client: newcomer } = await registerUser(ctx.app);
    const zero = await newcomer.post('/api/v1/games/word-kites/results', { ...result, score: 0 });
    expect(zero.json()).toMatchObject({ isRecord: false, previousBest: null });
  });
});

describe('certificados', () => {
  it('emite certificados verificables solo si se cumplen los requisitos', async () => {
    const { client } = await registerUser(ctx.app);
    await client.patch('/api/v1/me/profile', { displayName: 'Lucía Teclas' });
    const short = await issue(client, { mode: 'words', language: 'es', durationSeconds: 15 });
    advanceServerClock(20_000);
    const shortResult = (await client.post(`/api/v1/tests/${short.id}/result`, { log: humanLog(short.text.slice(0, 60), 200) })).json();
    vi.useRealTimers();
    const rejected = await client.post('/api/v1/me/certificates', { resultId: shortResult.result.id });
    expect(rejected.statusCode).toBe(422);
    expect(rejected.json().error.code).toBe('certificate_requirements_not_met');

    const test = await issue(client, { mode: 'words', language: 'es', durationSeconds: 60 });
    advanceServerClock(70_000);
    const outcome = (await client.post(`/api/v1/tests/${test.id}/result`, { log: humanLog(test.text.slice(0, 150), 150) })).json();
    vi.useRealTimers();
    expect(outcome.result.wpm).toBe(30);

    const mine = (await client.get('/api/v1/me/certificates')).json();
    expect(mine.eligible).toEqual([expect.objectContaining({ resultId: outcome.result.id, category: 'basic' })]);

    const issued = await client.post('/api/v1/me/certificates', { resultId: outcome.result.id });
    expect(issued.statusCode).toBe(201);
    const certificate = issued.json().certificate;
    expect(certificate).toMatchObject({ holderName: 'Lucía Teclas', category: 'basic', wpm: 30, revoked: false });
    expect(certificate.code).toMatch(/^MT-[A-Z2-9]{4}-[A-Z2-9]{4}$/);

    const verify = await ctx.app.inject({ method: 'GET', url: `/api/v1/certificates/${certificate.code}` });
    expect(verify.json().certificate).toMatchObject({ holderName: 'Lucía Teclas', revoked: false });
    expect((await client.post('/api/v1/me/certificates', { resultId: outcome.result.id })).statusCode).toBe(409);
    expect((await ctx.app.inject({ method: 'GET', url: '/api/v1/certificates/MT-AAAA-AAAA' })).statusCode).toBe(404);
  });
});
