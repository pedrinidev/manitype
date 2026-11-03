import { expect, test } from '@playwright/test';
import { targetText, typeText } from './helpers';

test.describe('invitado', () => {
  test('portada: prueba rápida en el hero y cifras reales', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Escribe sin mirar');
    // Cifras reales: o bien la franja de estadísticas o el aviso de que aún no hay pruebas.
    await expect(page.locator('.stats-strip').locator('.strip, p').first()).toBeVisible();
    const text = await targetText(page, '.hero-play');
    await typeText(page, text, 30, '.hero-play');
    await expect(page.locator('.mini-result')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('speed test por palabras: resultado local, estadísticas y récord', async ({ page }) => {
    await page.goto('/test');
    await page.getByRole('radio', { name: 'Palabras' }).first().click();
    await page.getByRole('radio', { name: '10', exact: true }).click();
    const text = await targetText(page);
    expect(text.trim().split(' ')).toHaveLength(10);
    await expect(page.locator('.caret')).toHaveCSS('transform', /matrix/);
    await typeText(page, text);
    await expect(page.getByText('Resultado calculado en tu navegador')).toBeVisible();
    await expect(page.locator('.result-wpm')).not.toHaveText('0');
    await expect(page.getByText('¡Nuevo récord personal!')).toBeVisible();
    await expect(page.getByText('Crea una cuenta para guardar tu historial')).toBeVisible();
    // La tabla accesible del gráfico no debe alargar la página con espacio vacío.
    const hiddenHeights = await page.locator('.sr-only').evaluateAll((els) => els.map((el) => el.getBoundingClientRect().height));
    expect(Math.max(...hiddenHeights)).toBeLessThanOrEqual(1);

    await page.goto('/stats');
    await expect(page.getByText('Estás viendo las estadísticas guardadas en este navegador')).toBeVisible();
    const tests = page.locator('.stat-tile', { hasText: 'Pruebas' }).locator('.stat-value');
    await expect(tests).toHaveText('1');
  });

  test('marca errores y cuenta correcciones', async ({ page }) => {
    await page.goto('/test');
    await page.getByRole('radio', { name: 'Palabras' }).first().click();
    await page.getByRole('radio', { name: '10', exact: true }).click();
    const text = await targetText(page);
    await page.locator('.typing-box').click();
    await page.keyboard.type('#', { delay: 60 });
    await expect(page.locator('.ch.x')).toHaveCount(1);
    await page.keyboard.press('Backspace');
    await page.keyboard.type(text, { delay: 40 });
    await expect(page.locator('.stat-tile', { hasText: 'Correcciones' }).locator('.stat-value')).toHaveText('1');
    await expect(page.locator('.stat-tile', { hasText: /^Errores/ }).locator('.stat-value')).toHaveText('1');
  });

  test('Tab reinicia la prueba con un texto nuevo', async ({ page }) => {
    await page.goto('/test');
    const first = await targetText(page);
    await page.locator('.typing-box').click();
    await page.keyboard.press('Tab');
    await expect(page.locator('.typing-text')).not.toHaveText(first);
  });

  test('academia: lección con evaluación y progreso local', async ({ page }) => {
    await page.goto('/learn');
    await page.locator('.lesson-item').first().click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Bienvenida a la mecanografía');
    const text = await targetText(page);
    await typeText(page, text, 120);
    await expect(page.locator('.evaluation')).toBeVisible();
    await expect(page.getByText('¡Ejercicio superado!')).toBeVisible();
    await page.goto('/learn');
    await expect(page.locator('.lesson-item.done')).toHaveCount(1);
  });

  test('cambio de idioma de la interfaz', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Idioma de la interfaz' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Type without looking');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  });

  test('las rutas protegidas piden iniciar sesión', async ({ page }) => {
    await page.goto('/certificates');
    await expect(page).toHaveURL(/\/login\?next=%2Fcertificates/);
  });

  test('Typing Rally: nivel elegido, error corregido sin retroceder y victoria', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto('/games/typing-rally');
    await page.getByRole('radio', { name: /^Nivel 2:/ }).click();
    await page.getByRole('radio', { name: 'Corta' }).click();
    await expect(page.locator('.rally-level-info')).toContainText('Nivel 2 · Aprendiz');
    await page.getByRole('button', { name: 'Jugar' }).click();
    await expect(page.locator('.rt-lane')).toHaveCount(4);
    await expect(page.locator('.rt-lights')).toBeVisible();
    const text = await targetText(page, '.game-rally');
    await typeText(page, text.slice(0, 10), 60, '.game-rally');
    // Un error y Retroceso: en Typing Rally el error no se escribe, así que el
    // retroceso no debe borrar letras correctas (antes el coche retrocedía).
    await page.keyboard.type(text[10] === 'q' ? 'z' : 'q');
    await page.keyboard.press('Backspace');
    await page.keyboard.type(text.slice(10), { delay: 60 });
    await expect(page.locator('.rt-lane.is-me .rt-place')).toHaveText('1');
    await expect(page.locator('.game-highlight')).toContainText('1.º puesto', { timeout: 15_000 });
    await expect(page.locator('.game-highlight')).toContainText('¡Subes al nivel 3!');
    // Jugar otra vez vuelve al selector con el nivel siguiente propuesto.
    await page.getByRole('button', { name: 'Jugar otra vez' }).click();
    await expect(page.getByRole('radio', { name: /^Nivel 3:/ })).toHaveAttribute('aria-checked', 'true');
    expect(errors).toEqual([]);
  });

  test('Cometas de Palabras: atrapa una cometa sin estallidos y termina al perder las vidas', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto('/games/word-kites');
    await page.getByRole('button', { name: 'Jugar' }).click();
    await expect(page.locator('.kt-banner')).toContainText('¡Oleada 1!');
    // Espera a que una cometa suba lo suficiente y escribe su palabra.
    const word = await page.waitForFunction(() => {
      const sky = document.querySelector('.kt-sky')!.getBoundingClientRect();
      const visible = [...document.querySelectorAll('.kt-kite')].find((k) => k.getBoundingClientRect().top - sky.top < sky.height * 0.6);
      return visible?.querySelector('.kt-word')?.textContent || null;
    }, null, { timeout: 30_000 });
    await page.keyboard.type((await word.jsonValue())!, { delay: 70 });
    await expect(page.locator('.kt-kite.is-caught')).toHaveCount(1);
    await expect(page.locator('.kt-points').first()).toBeVisible();
    // Accesibilidad: ni globos, ni confeti, ni estallidos.
    await expect(page.locator('.bl-balloon, .bl-burst, .bl-ring')).toHaveCount(0);
    // Sin escribir más, las cometas se alejan y se acaban las vidas.
    await expect(page.locator('.game-highlight')).toContainText('Cometas atrapadas: 1', { timeout: 90_000 });
    await expect(page.getByText('¡Nuevo récord!')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('desafío sin cuenta: mismo texto, objetivo y marca local', async ({ page }) => {
    await page.goto('/compete?tab=challenges');
    await expect(page.getByText('Juegas como invitado')).toBeVisible();
    await page.locator('.challenge-card.period-daily').getByRole('link', { name: 'Aceptar desafío' }).click();
    await expect(page).toHaveURL(/\/compete\/challenge\//);
    const id = page.url().split('/').pop()!;
    const { challenge } = await (await page.request.get(`/api/v1/challenges/${id}`)).json();
    // La caja pinta el texto por bloques: lo visible es el comienzo del texto del desafío.
    expect(challenge.text.startsWith(await targetText(page))).toBe(true);
    await typeText(page, challenge.text, 8);
    await expect(page.locator('.challenge-outcome')).toContainText('Objetivo cumplido');
    await expect(page.getByText('Como invitado, tu marca se guarda solo en este navegador')).toBeVisible();
    await page.goto('/compete?tab=challenges');
    await expect(page.locator('.challenge-card.period-daily')).toContainText('Tu mejor marca');
  });

  test('menú móvil', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await page.getByRole('button', { name: 'Menú' }).click();
    await page.locator('#mobile-nav').getByRole('link', { name: 'Juegos' }).click();
    await expect(page).toHaveURL(/\/games$/);
    await expect(page.locator('.game-tile')).toHaveCount(3);
  });
});
