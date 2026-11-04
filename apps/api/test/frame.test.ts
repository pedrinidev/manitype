import { describe, expect, it } from 'vitest';
import { createTestApp } from './helpers.js';

/**
 * Quién puede mostrar ManiType dentro de un marco.
 *
 * Por defecto, nadie: es la defensa contra el secuestro de clics en un sitio
 * con sesión iniciada. `FRAME_ANCESTORS` abre la puerta a orígenes concretos,
 * y entonces `X-Frame-Options` tiene que desaparecer — solo sabe decir DENY o
 * SAMEORIGIN, no puede nombrar a un tercero, y los navegadores que lo leen
 * bloquearían el marco que la CSP sí autoriza.
 */
const directiva = (csp: string | undefined) =>
  (csp ?? '')
    .split(';')
    .map((d) => d.trim())
    .find((d) => d.startsWith('frame-ancestors'));

describe('marco (frame-ancestors)', () => {
  it('sin configurar, nadie puede enmarcar el sitio', async () => {
    const ctx = await createTestApp();
    const res = await ctx.app.inject({ method: 'GET', url: '/api/health' });
    expect(directiva(res.headers['content-security-policy'] as string)).toBe("frame-ancestors 'none'");
    expect(res.headers['x-frame-options']).toBeDefined();
    await ctx.close();
  });

  it('con un origen configurado, solo ese y el propio', async () => {
    const ctx = await createTestApp({ FRAME_ANCESTORS: 'https://pedrinidev.com' });
    const res = await ctx.app.inject({ method: 'GET', url: '/api/health' });
    expect(directiva(res.headers['content-security-policy'] as string)).toBe("frame-ancestors 'self' https://pedrinidev.com");
    expect(res.headers['x-frame-options']).toBeUndefined();
    await ctx.close();
  });
});
