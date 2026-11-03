import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { Client, ORIGIN, createTestApp, humanLog, registerUser, type TestContext } from './helpers.js';

const RACE_TEXT = 'abc def';
let ctx: TestContext;
let baseUrl: string;

beforeAll(async () => {
  ctx = await createTestApp({}, { races: { countdownMs: 300, textProvider: async () => RACE_TEXT } });
  await ctx.app.listen({ port: 0, host: '127.0.0.1' });
  const { port } = ctx.app.server.address() as AddressInfo;
  baseUrl = `ws://127.0.0.1:${port}`;
});
afterAll(async () => ctx.close());

interface Racer {
  ws: WebSocket;
  messages: Record<string, unknown>[];
  waitFor(predicate: (m: Record<string, unknown>) => boolean, timeoutMs?: number): Promise<Record<string, unknown>>;
  send(message: unknown): void;
}

function connect(client: Client, code: string, origin = ORIGIN, name?: string): Promise<Racer> {
  const cookie = [...client.cookies].map(([k, v]) => `${k}=${v}`).join('; ');
  const query = name === undefined ? '' : `?name=${encodeURIComponent(name)}`;
  const ws = new WebSocket(`${baseUrl}/ws/races/${code}${query}`, { headers: { cookie, origin } });
  const messages: Record<string, unknown>[] = [];
  const waiters: { predicate: (m: Record<string, unknown>) => boolean; resolve: (m: Record<string, unknown>) => void }[] = [];
  ws.on('message', (raw) => {
    const message = JSON.parse(raw.toString()) as Record<string, unknown>;
    messages.push(message);
    for (const w of [...waiters]) if (w.predicate(message)) {
      waiters.splice(waiters.indexOf(w), 1);
      w.resolve(message);
    }
  });
  const racer: Racer = {
    ws,
    messages,
    send: (message) => ws.send(JSON.stringify(message)),
    waitFor: (predicate, timeoutMs = 5000) =>
      new Promise((resolve, reject) => {
        const found = messages.find(predicate);
        if (found) return resolve(found);
        const timer = setTimeout(() => reject(new Error(`timeout; recibidos: ${JSON.stringify(messages.slice(-3))}`)), timeoutMs);
        waiters.push({ predicate, resolve: (m) => (clearTimeout(timer), resolve(m)) });
      }),
  };
  return new Promise((resolve, reject) => {
    ws.once('open', () => resolve(racer));
    ws.once('error', reject);
  });
}

const roomState = (m: Record<string, unknown>) => (m.type === 'state' ? (m.room as Record<string, unknown>) : null);

describe('carreras multijugador', () => {
  it('sincroniza salida, valida resultados y asigna posiciones por llegada', async () => {
    const alice = await registerUser(ctx.app, 'race_alice');
    const bob = await registerUser(ctx.app, 'race_bob');
    const created = await alice.client.post('/api/v1/races', { language: 'es', isPrivate: false });
    expect(created.statusCode).toBe(201);
    const { code } = created.json();
    expect((await bob.client.get('/api/v1/races')).json().rooms.map((r: { code: string }) => r.code)).toContain(code);

    const a = await connect(alice.client, code);
    const b = await connect(bob.client, code);
    await a.waitFor((m) => (roomState(m)?.participants as unknown[] | undefined)?.length === 2);
    a.send({ type: 'ready', ready: true });
    b.send({ type: 'ready', ready: true });

    const countdown = await a.waitFor((m) => roomState(m)?.status === 'countdown');
    expect(roomState(countdown)?.text).toBe(RACE_TEXT);
    expect(typeof roomState(countdown)?.startAt).toBe('number');
    await a.waitFor((m) => roomState(m)?.status === 'running');

    a.send({ type: 'progress', position: 3, wpm: 40 });
    await b.waitFor((m) => ((roomState(m)?.participants as { username: string; progress: number }[] | undefined) ?? []).some((p) => p.username === 'race_alice' && p.progress > 0.4));

    // Esperamos tiempo real suficiente: el servidor rechaza llegadas más rápidas que el reloj.
    await new Promise((r) => setTimeout(r, 1200));
    a.send({ type: 'finish', log: humanLog(RACE_TEXT, 120) });
    const aliceResult = await a.waitFor((m) => m.type === 'result');
    expect((aliceResult.outcome as { result: { status: string } }).result.status).toBe('valid');
    b.send({ type: 'finish', log: humanLog(RACE_TEXT, 150) });
    await b.waitFor((m) => m.type === 'result');

    const final = await a.waitFor((m) => roomState(m)?.status === 'finished');
    const participants = roomState(final)!.participants as { username: string; position: number; finished: boolean }[];
    expect(participants.find((p) => p.username === 'race_alice')?.position).toBe(1);
    expect(participants.find((p) => p.username === 'race_bob')?.position).toBe(2);

    const { rows } = await ctx.db.query<{ username: string; position: number; result_id: string | null }>(
      `SELECT u.username, rp.position, rp.result_id FROM race_participants rp JOIN users u ON u.id = rp.user_id ORDER BY rp.position`,
    );
    expect(rows.map((r) => [r.username, r.position])).toEqual([['race_alice', 1], ['race_bob', 2]]);
    expect(rows.every((r) => r.result_id)).toBe(true);

    const codes = ((aliceResult.outcome as { progress: { achievements: { code: string }[] } }).progress.achievements).map((x) => x.code);
    expect(codes).toEqual(expect.arrayContaining(['race_first', 'race_win']));
    const history = (await alice.client.get('/api/v1/me/races')).json().races;
    expect(history[0]).toMatchObject({ position: 1, participants: 2 });
    a.ws.close();
    b.ws.close();
  });

  it('descalifica llegadas imposibles', async () => {
    const carol = await registerUser(ctx.app);
    const dave = await registerUser(ctx.app);
    const { code } = (await carol.client.post('/api/v1/races', { language: 'en' })).json();
    const c = await connect(carol.client, code);
    const d = await connect(dave.client, code);
    await c.waitFor((m) => (roomState(m)?.participants as unknown[] | undefined)?.length === 2);
    c.send({ type: 'start' });
    await c.waitFor((m) => roomState(m)?.status === 'running');
    // Registro de 7 s enviado inmediatamente: más rápido que el tiempo real transcurrido.
    c.send({ type: 'finish', log: humanLog(RACE_TEXT, 1000) });
    const error = await c.waitFor((m) => m.type === 'error');
    expect(error.code).toBe('result_rejected');
    const state = await d.waitFor((m) => ((roomState(m)?.participants as { disqualified: boolean }[] | undefined) ?? []).some((p) => p.disqualified));
    expect(state).toBeTruthy();
    c.ws.close();
    d.ws.close();
  });

  it('rechaza conexiones sin identidad, con origen ajeno o a salas inexistentes', async () => {
    const eve = await registerUser(ctx.app);
    const { code } = (await eve.client.post('/api/v1/races', { language: 'es' })).json();
    const anonymous = await connect(new Client(ctx.app), code, ORIGIN, 'Sin cookie');
    expect((await anonymous.waitFor((m) => m.type === 'error')).code).toBe('guest_required');
    const guest = new Client(ctx.app);
    expect((await guest.post('/api/v1/races/guest')).json()).toEqual({ guest: true });
    const badName = await connect(guest, code, ORIGIN, '<b>');
    expect((await badName.waitFor((m) => m.type === 'error')).code).toBe('invalid_guest_name');
    const foreign = await connect(eve.client, code, 'https://evil.example');
    expect((await foreign.waitFor((m) => m.type === 'error')).code).toBe('bad_origin');
    const missing = await connect(eve.client, 'ZZZZZ');
    expect((await missing.waitFor((m) => m.type === 'error')).code).toBe('room_not_found');
    const own = await connect(eve.client, code);
    own.send({ type: 'start' });
    expect((await own.waitFor((m) => m.type === 'error')).code).toBe('not_enough_players');
    own.send({ type: 'unknown' });
    expect((await own.waitFor((m) => m.type === 'error' && m.code === 'invalid_message')).code).toBe('invalid_message');
    own.ws.close();
  });
});

describe('carreras con invitados', () => {
  it('un invitado crea la sala, corre contra un usuario y su llegada se valida sin guardarse', async () => {
    const guest = new Client(ctx.app);
    const created = await guest.post('/api/v1/races', { language: 'es', isPrivate: true });
    expect(created.statusCode, created.body).toBe(201);
    expect(guest.cookies.has('mt_guest')).toBe(true);
    const { code } = created.json();
    // Misma identidad: no abre una segunda sala.
    expect((await guest.post('/api/v1/races', { language: 'es' })).json().code).toBe(code);

    const frank = await registerUser(ctx.app, 'race_frank');
    const g = await connect(guest, code, ORIGIN, '  Piloto   Veloz ');
    const welcome = await g.waitFor((m) => m.type === 'welcome');
    expect(welcome).toMatchObject({ name: 'Piloto Veloz', guest: true });
    const f = await connect(frank.client, code);
    const state = roomState(await g.waitFor((m) => (roomState(m)?.participants as unknown[] | undefined)?.length === 2))!;
    expect(state.hostPid).toBe(welcome.pid);
    const people = state.participants as { pid: string; username: string; guest: boolean }[];
    expect(people.map((p) => [p.username, p.guest])).toEqual([['Piloto Veloz', true], ['race_frank', false]]);
    expect(JSON.stringify(state)).not.toContain('guest:');

    g.send({ type: 'start' });
    await g.waitFor((m) => roomState(m)?.status === 'running');
    await new Promise((r) => setTimeout(r, 1200));
    g.send({ type: 'finish', log: humanLog(RACE_TEXT, 120) });
    const guestResult = await g.waitFor((m) => m.type === 'result');
    expect(guestResult).toMatchObject({ guest: true, result: { status: 'valid' } });
    expect((guestResult.result as { wpm: number }).wpm).toBeGreaterThan(0);
    f.send({ type: 'finish', log: humanLog(RACE_TEXT, 150) });
    await f.waitFor((m) => m.type === 'result');

    const final = roomState(await g.waitFor((m) => roomState(m)?.status === 'finished'))!;
    const standings = final.participants as { username: string; position: number }[];
    expect(standings.map((p) => [p.username, p.position])).toEqual([['Piloto Veloz', 1], ['race_frank', 2]]);
    // Solo el usuario registrado queda en la base de datos (con su puesto real).
    const { rows } = await ctx.db.query<{ position: number; created_by: string | null }>(
      `SELECT rp.position, r.created_by FROM races r JOIN race_participants rp ON rp.race_id = r.id WHERE r.code = $1`,
      [code],
    );
    expect(rows).toEqual([{ position: 2, created_by: null }]);
    g.ws.close();
    f.ws.close();
  });

  it('da nombres distintos a invitados con el mismo apodo y descalifica trampas de invitado', async () => {
    const one = new Client(ctx.app);
    const two = new Client(ctx.app);
    const { code } = (await one.post('/api/v1/races', { language: 'es' })).json();
    await two.post('/api/v1/races/guest');
    const a = await connect(one, code, ORIGIN, 'Rayo');
    const b = await connect(two, code, ORIGIN, 'rayo');
    expect((await b.waitFor((m) => m.type === 'welcome')).name).toBe('rayo 2');
    a.send({ type: 'start' });
    await a.waitFor((m) => roomState(m)?.status === 'running');
    a.send({ type: 'finish', log: humanLog(RACE_TEXT, 1000) });
    expect((await a.waitFor((m) => m.type === 'error')).code).toBe('result_rejected');
    const { rows } = await ctx.db.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM security_events WHERE event_type = 'race_result_rejected' AND user_id IS NULL`,
    );
    expect(rows[0]!.n).toBeGreaterThan(0);
    a.ws.close();
    b.ws.close();
  });
});
