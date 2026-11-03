/**
 * Capturas de revisión visual (no forma parte de la suite normal).
 * Uso: MANITYPE_SCREENSHOTS=<carpeta> npx playwright test -c playwright.config.ts e2e/visual.spec.ts
 */
import { expect, test } from '@playwright/test';
import { E2E_ADMIN } from '../playwright.config';
import { registerUser, targetText, typeText } from './helpers';

const out = process.env.MANITYPE_SCREENSHOTS;
test.skip(!out, 'Solo bajo demanda');

test('capturas de las pantallas principales', async ({ page }) => {
  test.setTimeout(240_000);
  const shot = (name: string, fullPage = true) => page.screenshot({ path: `${out}/${name}.png`, fullPage });
  await page.setViewportSize({ width: 1366, height: 860 });
  await registerUser(page, 'ana');

  for (let i = 0; i < 2; i++) {
    await page.goto('/test');
    await page.getByRole('radio', { name: 'Palabras' }).first().click();
    await page.getByRole('radio', { name: '25', exact: true }).click();
    const text = await targetText(page);
    await page.locator('.typing-box').click();
    await page.keyboard.type(text.slice(0, 40), { delay: 120 });
    if (i === 0) await shot('v_test_running', false);
    await page.keyboard.type('x', { delay: 120 });
    await page.keyboard.press('Backspace');
    await page.keyboard.type(text.slice(40), { delay: 100 });
    await expect(page.getByText('Resultado verificado por el servidor')).toBeVisible();
  }
  await shot('v_result');
  await page.goto('/stats');
  await expect(page.getByRole('heading', { name: 'Entrenamiento inteligente' })).toBeVisible();
  await shot('v_stats');
  await page.goto('/practice');
  await shot('v_practice');
  await page.goto('/learn');
  await shot('v_learn');
  await page.locator('.lesson-item').nth(4).click();
  await expect(page.locator('.typing-text')).not.toBeEmpty();
  await shot('v_lesson');
  await page.goto('/games');
  await shot('v_games');
  await page.goto('/games/typing-rally');
  await page.getByRole('button', { name: 'Jugar' }).click();
  await page.waitForTimeout(1500);
  await shot('v_rally', false);
  await page.goto('/games/word-kites');
  await page.getByRole('button', { name: 'Jugar' }).click();
  await page.waitForTimeout(6000);
  await shot('v_kites', false);
  await page.goto('/games/ice-cream-shop');
  await page.getByRole('button', { name: 'Jugar' }).click();
  await page.waitForTimeout(3000);
  await shot('v_icecream', false);
  await page.goto('/compete');
  await shot('v_compete');
  await page.goto('/compete?tab=challenges');
  await expect(page.locator('.challenge-card')).toHaveCount(3);
  await shot('v_challenges');
  await page.goto('/settings');
  await shot('v_settings');
  await page.goto('/profile');
  await expect(page.locator('.profile-hero')).toBeVisible();
  await shot('v_profile');
  await page.goto('/certificates');
  await shot('v_certificates');

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/test');
  await shot('m_test', false);
  await page.goto('/stats');
  await shot('m_stats');

  await page.setViewportSize({ width: 1366, height: 860 });
  await page.context().clearCookies();
  await page.goto('/login');
  await shot('v_login', false);
  await page.getByLabel('Usuario o email').fill(E2E_ADMIN.username);
  await page.getByLabel('Contraseña').fill(E2E_ADMIN.password);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.locator('.account-trigger')).toBeVisible();
  await page.goto('/admin');
  await shot('v_admin');
  await page.getByRole('tab', { name: 'Contenido' }).click();
  await expect(page.locator('.admin-page tbody tr').first()).toBeVisible();
  await shot('v_admin_content');
});
