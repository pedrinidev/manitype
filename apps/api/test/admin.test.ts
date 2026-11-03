import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Client, createTestApp, loginAdmin, registerUser, type TestContext } from './helpers.js';

let ctx: TestContext;
let superadmin: Client;
beforeAll(async () => {
  ctx = await createTestApp();
  superadmin = await loginAdmin(ctx.app);
});
afterAll(async () => ctx.close());

async function userWithRole(role: 'editor' | 'admin') {
  const user = await registerUser(ctx.app);
  const res = await superadmin.patch(`/api/v1/admin/users/${user.id}`, { role });
  expect(res.statusCode).toBe(204);
  // El rol se resuelve en cada petición: no hace falta volver a iniciar sesión.
  return user;
}

describe('roles y permisos', () => {
  it('un usuario normal no accede al panel', async () => {
    const { client } = await registerUser(ctx.app);
    expect((await client.get('/api/v1/admin/overview')).statusCode).toBe(403);
    expect((await client.get('/api/v1/admin/content/texts')).statusCode).toBe(403);
    expect((await new Client(ctx.app).get('/api/v1/admin/overview')).statusCode).toBe(401);
  });

  it('un editor gestiona contenido pero no usuarios ni juegos', async () => {
    const { client } = await userWithRole('editor');
    const created = await client.post('/api/v1/admin/content/texts', {
      language: 'es', type: 'phrase', title: null, content: 'Una frase nueva escrita por el equipo editorial.', difficulty: 'easy',
      topic: 'general', source: 'original', license: null, attribution: null, isPublished: true,
    });
    expect(created.statusCode, created.body).toBe(201);
    const text = created.json().item;
    expect(text.charCount).toBe(48);

    const updated = await client.patch(`/api/v1/admin/content/texts/${text.id}`, { difficulty: 'hard' });
    expect(updated.json().item.difficulty).toBe('hard');
    const list = await client.get('/api/v1/admin/content/texts?q=equipo%20editorial');
    expect(list.json().total).toBe(1);

    const licensedWithoutAttribution = await client.post('/api/v1/admin/content/texts', {
      language: 'es', type: 'phrase', title: null, content: 'Texto con licencia sin atribución.', difficulty: 'easy',
      topic: 'general', source: 'licensed', license: null, attribution: null, isPublished: true,
    });
    expect(licensedWithoutAttribution.statusCode).toBe(400);

    expect((await client.del(`/api/v1/admin/content/texts/${text.id}`)).statusCode).toBe(204);
    expect((await client.get('/api/v1/admin/users')).statusCode).toBe(403);
    expect((await client.get('/api/v1/admin/content/games')).statusCode).toBe(403);
  });

  it('valida las reglas de logros y crea desafíos con texto generado', async () => {
    const { client } = await userWithRole('editor');
    const bad = await client.post('/api/v1/admin/content/achievements', {
      code: 'bad_rule', category: 'x', name: { es: 'a', en: 'a' }, description: { es: 'a', en: 'a' }, icon: 'star',
      rule: { type: 'hack', value: 1 }, xpReward: 10, rewardTheme: null, isActive: true, sortOrder: 1,
    });
    expect(bad.statusCode).toBe(400);
    const challenge = await client.post('/api/v1/admin/content/challenges', {
      period: 'weekly', language: 'en', title: 'Special week', mode: 'numbers', durationSeconds: 30,
      goalWpm: 30, goalAccuracy: 90, xpReward: 100, startsAt: '2030-01-07T00:00:00Z', endsAt: '2030-01-14T00:00:00Z',
    });
    expect(challenge.statusCode, challenge.body).toBe(201);
    expect(challenge.json().item.targetText).toMatch(/^[0-9., ]+$/);
  });

  it('un admin modera usuarios con email enmascarado, pero no cambia roles', async () => {
    const { client } = await userWithRole('admin');
    const target = await registerUser(ctx.app, 'target_user');
    const users = (await client.get('/api/v1/admin/users?q=target_user')).json();
    expect(users.items[0].email).toBe('t***@test.dev');
    expect(users.items[0]).not.toHaveProperty('password_hash');

    expect((await client.patch(`/api/v1/admin/users/${target.id}`, { role: 'admin' })).statusCode).toBe(403);
    expect((await client.patch(`/api/v1/admin/users/${target.id}`, { status: 'suspended' })).statusCode).toBe(204);
    expect((await target.client.get('/api/v1/auth/me')).json().user).toBeNull();
    const login = await new Client(ctx.app).post('/api/v1/auth/login', { identifier: 'target_user', password: 'Secret-Pass-1' });
    expect(login.json().error.code).toBe('account_suspended');

    const { rows } = await ctx.db.query<{ id: string }>(`SELECT id FROM users WHERE username = 'root'`);
    expect((await client.patch(`/api/v1/admin/users/${rows[0]!.id}`, { status: 'suspended' })).statusCode).toBe(403);
    expect((await client.get('/api/v1/admin/settings')).statusCode).toBe(403);
  });

  it('el superadmin cambia la configuración general y queda auditado', async () => {
    const closed = await superadmin.put('/api/v1/admin/settings', { registration_open: false, announcement: 'Mantenimiento el lunes' });
    expect(closed.json().settings).toMatchObject({ registration_open: false, announcement: 'Mantenimiento el lunes' });
    const attempt = await new Client(ctx.app).post('/api/v1/auth/register', { username: 'late_user', email: 'late@test.dev', password: 'Secret-Pass-1' });
    expect(attempt.json().error.code).toBe('registration_closed');
    const pub = await new Client(ctx.app).get('/api/v1/settings/public');
    expect(pub.json().settings).toMatchObject({ announcement: 'Mantenimiento el lunes', registrationOpen: false });
    await superadmin.put('/api/v1/admin/settings', { registration_open: true });
    expect((await superadmin.put('/api/v1/admin/settings', { unknown_key: 1 })).statusCode).toBe(400);
    expect((await superadmin.put('/api/v1/admin/settings', { registration_open: 'yes' })).statusCode).toBe(400);

    const audit = (await superadmin.get('/api/v1/admin/audit')).json().items;
    const actions = audit.map((a: { action: string }) => a.action);
    expect(actions).toEqual(expect.arrayContaining(['update_settings', 'update_user', 'create', 'delete']));
    expect(audit[0].actor).toBeDefined();
  });

  it('nadie puede modificarse a sí mismo', async () => {
    const { rows } = await ctx.db.query<{ id: string }>(`SELECT id FROM users WHERE username = 'root'`);
    const res = await superadmin.patch(`/api/v1/admin/users/${rows[0]!.id}`, { role: 'user' });
    expect(res.json().error.code).toBe('cannot_modify_self');
  });

  it('muestra un resumen y protege contra recursos desconocidos', async () => {
    const overview = (await superadmin.get('/api/v1/admin/overview')).json().overview;
    expect(overview.lessons).toBe(60);
    expect((await superadmin.get('/api/v1/admin/content/users')).statusCode).toBe(404);
    expect((await superadmin.post('/api/v1/admin/content/games', {})).statusCode).toBe(403);
  });
});
