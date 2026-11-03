import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

/**
 * Auditoría automática de accesibilidad (WCAG 2.1 AA) con axe-core en las
 * pantallas principales, en tema oscuro y claro. Evita que vuelvan problemas
 * como el contraste insuficiente o los controles sin nombre accesible.
 */
const ROUTES = ['/', '/test', '/practice', '/learn', '/learn/lesson/5', '/games', '/games/typing-rally', '/games/word-kites', '/games/ice-cream-shop', '/compete', '/compete?tab=challenges', '/compete?tab=races', '/stats', '/settings', '/login', '/register', '/about/metrics'];

for (const scheme of ['dark', 'light'] as const) {
  test(`accesibilidad WCAG 2.1 AA sin infracciones (tema ${scheme === 'dark' ? 'oscuro' : 'claro'})`, async ({ browser }) => {
    const context = await browser.newContext({ colorScheme: scheme, locale: 'es-ES' });
    const page = await context.newPage();
    const failures: string[] = [];
    for (const route of ROUTES) {
      await page.goto(route);
      await page.waitForLoadState('networkidle');
      const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
      for (const v of violations) failures.push(`${route} · ${v.id} · ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(' ; ')}`);
    }
    expect(failures).toEqual([]);
    await context.close();
  });
}

test('teclado: pestañas y grupos de opciones con flechas; Escape cierra el menú móvil', async ({ page }) => {
  await page.goto('/compete');
  await page.getByRole('tab', { name: 'Rankings' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('tab', { name: 'Desafíos' })).toBeFocused();
  await expect(page).toHaveURL(/tab=challenges/);
  await page.goto('/games/typing-rally');
  await page.getByRole('radio', { name: /^Nivel 1:/ }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('radio', { name: /^Nivel 2:/ })).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByRole('radio', { name: /^Nivel 2:/ })).toBeFocused();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Menú' }).click();
  await expect(page.locator('#mobile-nav')).toHaveClass(/open/);
  await page.keyboard.press('Escape');
  await expect(page.locator('#mobile-nav')).not.toHaveClass(/open/);
  await expect(page.getByRole('button', { name: 'Menú' })).toBeFocused();
});
