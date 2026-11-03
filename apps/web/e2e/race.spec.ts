import { expect, test } from '@playwright/test';
import { registerUser, targetText } from './helpers';

test('carrera en tiempo real entre un usuario registrado y un invitado sin cuenta', async ({ browser }) => {
  const hostContext = await browser.newContext({ locale: 'es-ES' });
  const guestContext = await browser.newContext({ locale: 'es-ES' });
  const host = await hostContext.newPage();
  const guest = await guestContext.newPage();
  await registerUser(host, 'host');

  await host.goto('/compete?tab=races');
  await host.getByRole('button', { name: 'Crear sala' }).click();
  await expect(host).toHaveURL(/\/compete\/race\/[A-Z2-9]{5}$/);
  const code = host.url().split('/').pop()!;

  // El invitado entra libre: elige apodo y se une con el código.
  await guest.goto('/compete?tab=races');
  await guest.getByLabel('Tu apodo').fill('Rayo Invitado');
  await guest.getByLabel('Unirse con código').fill(code);
  await guest.getByRole('button', { name: 'Unirse', exact: true }).last().click();
  await expect(guest).toHaveURL(new RegExp(`/compete/race/${code}$`));

  await expect(host.locator('.rt-lane')).toHaveCount(2);
  await expect(host.locator('.rt-lane', { hasText: 'Rayo Invitado' })).toContainText('invitado');
  await host.getByRole('button', { name: 'Estoy listo' }).click();
  await guest.getByRole('button', { name: 'Estoy listo' }).click();

  // Semáforo sincronizado por el servidor y luego, carrera.
  await expect(host.locator('.rt-lights')).toBeVisible();
  const text = await targetText(host);
  expect(await targetText(guest)).toBe(text);

  await host.locator('.typing-box').click();
  await guest.locator('.typing-box').click();
  // Ritmos humanos (~170 y ~110 WPM): más de 300 WPM sería descalificado por el antitrampas.
  await Promise.all([host.keyboard.type(text, { delay: 65 }), guest.keyboard.type(text, { delay: 105 })]);

  await expect(host.getByRole('heading', { name: 'Carrera terminada' })).toBeVisible({ timeout: 60_000 });
  const standings = host.locator('.race-controls .podium-list li');
  await expect(standings.first()).toContainText('host_');
  await expect(standings.nth(1)).toContainText('Rayo Invitado');
  await expect(guest.getByText('Resultado validado')).toBeVisible();
  await expect(host.locator('.rt-lane.is-me .rt-place')).toHaveText('1');

  await hostContext.close();
  await guestContext.close();
});
