import { expect, type Page } from '@playwright/test';

/** Lee el texto objetivo de la caja de escritura visible. */
export async function targetText(page: Page, scope = ''): Promise<string> {
  const text = page.locator(`${scope} .typing-text`).first();
  await expect(text).not.toBeEmpty();
  return (await text.textContent()) ?? '';
}

/** Escribe el texto con un ritmo humano (el servidor rechaza ritmos imposibles). */
export async function typeText(page: Page, text: string, delay = 45, scope = ''): Promise<void> {
  await page.locator(`${scope} .typing-box`).first().click();
  await page.keyboard.type(text, { delay });
}

/**
 * Escribe con un ritmo humano variable (±40 % alrededor de `delay`). Úsalo
 * cuando el servidor valida el resultado: un ritmo constante se marca como
 * robótico (desviación de intervalos < 3 ms) y no da XP ni logros.
 */
export async function typeHuman(page: Page, text: string, delay = 110, scope = ''): Promise<void> {
  await page.locator(`${scope} .typing-box`).first().click();
  for (const char of text) {
    await page.keyboard.type(char);
    await page.waitForTimeout(Math.round(delay * (0.6 + Math.random() * 0.8)));
  }
}

let counter = 0;
export async function registerUser(page: Page, prefix = 'e2e'): Promise<string> {
  counter++;
  const username = `${prefix}_${Date.now().toString(36)}_${counter}`.slice(0, 24);
  await page.goto('/register');
  await page.getByLabel('Nombre de usuario').fill(username);
  await page.getByLabel('Email').fill(`${username}@manitype.test`);
  await page.getByLabel('Contraseña').fill('Una-frase-larga-segura-1');
  await page.getByRole('button', { name: 'Crear cuenta' }).click();
  await expect(page.locator('.account-trigger')).toBeVisible();
  return username;
}
