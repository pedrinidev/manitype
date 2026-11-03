import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Client, ORIGIN, createTestApp, registerUser, type TestContext } from './helpers.js';

let ctx: TestContext;
beforeAll(async () => {
  ctx = await createTestApp();
});
afterAll(async () => ctx.close());

describe('autenticación', () => {
  it('emite la cookie CSRF y devuelve user null a invitados', async () => {
    const client = new Client(ctx.app);
    const res = await client.get('/api/v1/auth/me');
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ user: null });
    expect(client.cookies.has('mt_csrf')).toBe(true);
  });

  it('registra, crea sesión httpOnly y crea perfil y ajustes', async () => {
    const client = new Client(ctx.app);
    const res = await client.post('/api/v1/auth/register', { username: 'ana_typer', email: 'Ana@Example.com', password: 'Muy-segura-1', uiLanguage: 'en' });
    expect(res.statusCode).toBe(201);
    const { user } = res.json();
    expect(user.username).toBe('ana_typer');
    expect(user.role).toBe('user');
    expect(user.profile.level.level).toBe(1);
    expect(user.settings.uiLanguage).toBe('en');
    expect(user.settings.keyboardLayout).toBe('en-qwerty');
    expect(user.unlockedThemes).toEqual(['midnight', 'paper']);
    expect(user).not.toHaveProperty('email');
    const setCookie = String(res.headers['set-cookie']);
    expect(setCookie).toMatch(/mt_session=.*HttpOnly/i);
    expect(setCookie).toMatch(/SameSite=Lax/i);

    const me = await client.get('/api/v1/auth/me');
    expect(me.json().user.username).toBe('ana_typer');

    const { rows } = await ctx.db.query<{ password_hash: string; email: string }>('SELECT password_hash, email FROM users WHERE username = $1', ['ana_typer']);
    expect(rows[0]?.password_hash).toMatch(/^scrypt\$10\$8\$1\$/);
    expect(rows[0]?.password_hash).not.toContain('Muy-segura-1');
    expect(rows[0]?.email).toBe('ana@example.com');
  });

  it('rechaza usuarios y emails duplicados sin distinguir mayúsculas', async () => {
    const client = new Client(ctx.app);
    const dupUser = await client.post('/api/v1/auth/register', { username: 'ANA_TYPER', email: 'otra@example.com', password: 'Muy-segura-1' });
    expect(dupUser.statusCode).toBe(409);
    expect(dupUser.json().error.code).toBe('username_taken');
    const dupEmail = await client.post('/api/v1/auth/register', { username: 'otra', email: 'ANA@example.com', password: 'Muy-segura-1' });
    expect(dupEmail.json().error.code).toBe('email_taken');
  });

  it('valida las entradas', async () => {
    const client = new Client(ctx.app);
    const res = await client.post('/api/v1/auth/register', { username: 'a b<script>', email: 'no-email', password: '123' });
    expect(res.statusCode).toBe(400);
    const fields = res.json().error.details.map((d: { path: string }) => d.path);
    expect(fields).toEqual(expect.arrayContaining(['username', 'email', 'password']));
  });

  it('inicia sesión con usuario o email y rechaza credenciales incorrectas', async () => {
    const client = new Client(ctx.app);
    const bad = await client.post('/api/v1/auth/login', { identifier: 'ana_typer', password: 'incorrecta' });
    expect(bad.statusCode).toBe(401);
    expect(bad.json().error.code).toBe('invalid_credentials');
    const unknown = await client.post('/api/v1/auth/login', { identifier: 'nadie', password: 'incorrecta' });
    expect(unknown.json().error.code).toBe('invalid_credentials');
    const byEmail = await client.post('/api/v1/auth/login', { identifier: 'ANA@example.com', password: 'Muy-segura-1' });
    expect(byEmail.statusCode).toBe(200);
    const { rows } = await ctx.db.query<{ n: number }>(`SELECT count(*)::int AS n FROM security_events WHERE event_type = 'login_failed'`);
    expect(rows[0]?.n).toBeGreaterThanOrEqual(2);
  });

  it('cierra sesión e invalida la sesión en el servidor', async () => {
    const { client } = await registerUser(ctx.app);
    const token = client.cookies.get('mt_session')!;
    expect((await client.post('/api/v1/auth/logout')).statusCode).toBe(204);
    const replay = await ctx.app.inject({ method: 'GET', url: '/api/v1/auth/me', headers: { cookie: `mt_session=${token}` } });
    expect(replay.json().user).toBeNull();
  });

  it('cambia la contraseña y cierra las demás sesiones', async () => {
    const { client, username } = await registerUser(ctx.app);
    const other = new Client(ctx.app);
    await other.post('/api/v1/auth/login', { identifier: username, password: 'Secret-Pass-1' });
    const res = await client.post('/api/v1/me/password', { currentPassword: 'Secret-Pass-1', newPassword: 'Nueva-Pass-2' });
    expect(res.statusCode).toBe(204);
    expect((await other.get('/api/v1/auth/me')).json().user).toBeNull();
    expect((await client.get('/api/v1/auth/me')).json().user.username).toBe(username);
    const relogin = await new Client(ctx.app).post('/api/v1/auth/login', { identifier: username, password: 'Nueva-Pass-2' });
    expect(relogin.statusCode).toBe(200);
  });

  it('borra la cuenta y todos sus datos', async () => {
    const { client, id } = await registerUser(ctx.app);
    expect((await client.del('/api/v1/me', { password: 'mal' })).statusCode).toBe(401);
    expect((await client.del('/api/v1/me', { password: 'Secret-Pass-1' })).statusCode).toBe(204);
    const { rows } = await ctx.db.query('SELECT 1 FROM user_profiles WHERE user_id = $1', [id]);
    expect(rows).toHaveLength(0);
  });
});

describe('protección CSRF y origen', () => {
  it('rechaza peticiones sin token CSRF', async () => {
    const res = await ctx.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { identifier: 'x', password: 'y' }, headers: { origin: ORIGIN } });
    expect(res.statusCode).toBe(403);
    expect(res.json().error.code).toBe('csrf_failed');
  });

  it('rechaza orígenes no permitidos', async () => {
    const client = new Client(ctx.app);
    const res = await client.request('POST', '/api/v1/auth/login', { identifier: 'x', password: 'y' }, { origin: 'https://evil.example' });
    expect(res.statusCode).toBe(403);
    expect(res.json().error.code).toBe('bad_origin');
  });

  it('exige sesión en endpoints protegidos', async () => {
    const res = await new Client(ctx.app).post('/api/v1/tests', { mode: 'words' });
    expect(res.statusCode).toBe(401);
  });

  it('envía cabeceras de seguridad', async () => {
    const res = await ctx.app.inject({ method: 'GET', url: '/api/health' });
    expect(res.headers['content-security-policy']).toContain("default-src 'self'");
    expect(res.headers['x-content-type-options']).toBe('nosniff');
  });
});

describe('perfil y ajustes', () => {
  it('actualiza el perfil, oculta perfiles privados y valida temas bloqueados', async () => {
    const { client, username } = await registerUser(ctx.app);
    const update = await client.patch('/api/v1/me/profile', { displayName: 'Tecla Veloz', country: 'ES', bio: 'Hola' });
    expect(update.statusCode).toBe(200);
    expect(update.json().user.profile.displayName).toBe('Tecla Veloz');

    const publicView = await new Client(ctx.app).get(`/api/v1/users/${username}`);
    expect(publicView.json().profile).toMatchObject({ username, private: false, country: 'ES' });
    expect(publicView.json().profile).not.toHaveProperty('email');

    await client.patch('/api/v1/me/profile', { visibility: 'private' });
    const hidden = await new Client(ctx.app).get(`/api/v1/users/${username}`);
    expect(hidden.json().profile).toEqual({ username, private: true });
    const own = await client.get(`/api/v1/users/${username}`);
    expect(own.json().profile.isOwner).toBe(true);

    const locked = await client.put('/api/v1/me/settings', { theme: 'neon' });
    expect(locked.statusCode).toBe(403);
    expect(locked.json().error.code).toBe('theme_locked');
    const ok = await client.put('/api/v1/me/settings', { theme: 'paper', fontSize: 30, stopOnError: true });
    expect(ok.json().user.settings).toMatchObject({ theme: 'paper', fontSize: 30, stopOnError: true });
    const invalid = await client.patch('/api/v1/me/profile', { displayName: 'x\u0000y' });
    expect(invalid.statusCode).toBe(400);
  });
});

describe('limitación de solicitudes', () => {
  it('limita los intentos de autenticación', async () => {
    const limited = await createTestApp({ AUTH_RATE_LIMIT_MAX: '3' });
    try {
      const client = new Client(limited.app);
      const codes: number[] = [];
      for (let i = 0; i < 5; i++) codes.push((await client.post('/api/v1/auth/login', { identifier: 'nadie', password: 'x' })).statusCode);
      expect(codes.slice(0, 3)).toEqual([401, 401, 401]);
      expect(codes[4]).toBe(429);
    } finally {
      await limited.close();
    }
  });
});
