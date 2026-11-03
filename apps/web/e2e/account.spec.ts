import { expect, test } from '@playwright/test';
import { E2E_ADMIN } from '../playwright.config';
import { registerUser, targetText, typeHuman } from './helpers';

test.describe('usuario registrado', () => {
  test('registro, prueba verificada por el servidor, estadísticas, logros y perfil', async ({ page }) => {
    const username = await registerUser(page);
    await page.goto('/test');
    await page.getByRole('radio', { name: 'Palabras' }).first().click();
    await page.getByRole('radio', { name: '10', exact: true }).click();
    const text = await targetText(page);
    await typeHuman(page, text, 110); // ~110 WPM y ritmo variable: ni muy rápido ni robótico (iría a revisión)
    await expect(page.getByText('Resultado verificado por el servidor')).toBeVisible();
    await expect(page.getByText('Logros desbloqueados')).toBeVisible();
    await expect(page.getByText('Primera prueba', { exact: true })).toBeVisible();

    await page.goto('/stats');
    await expect(page.locator('.stat-tile', { hasText: 'Pruebas' }).locator('.stat-value')).toHaveText('1');
    await expect(page.getByRole('heading', { name: 'Entrenamiento inteligente' })).toBeVisible();
    await expect(page.locator('.achievement.unlocked')).not.toHaveCount(0);

    await page.goto('/profile');
    await expect(page).toHaveURL(new RegExp(`/u/${username}$`));
    await expect(page.locator('.profile-id').getByText(`@${username}`)).toBeVisible();
  });

  test('ajustes: tema, perfil privado y temas bloqueados', async ({ page }) => {
    const username = await registerUser(page);
    await page.goto('/settings');
    await page.getByRole('radio', { name: /Papel/ }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'paper');
    await expect(page.getByRole('radio', { name: /Neón/ })).toBeDisabled();
    await page.getByRole('radio', { name: 'Privado' }).click();
    await expect(page.getByText('Guardado').first()).toBeVisible();
    await page.context().clearCookies();
    await page.goto(`/u/${username}`);
    await expect(page.getByText('Este perfil es privado.')).toBeVisible();
  });

  test('juego: Heladería de Palabras, servir clientes, puntuación guardada y ranking', async ({ page }) => {
    const username = await registerUser(page);
    await page.goto('/games/ice-cream-shop');
    await page.getByRole('button', { name: 'Jugar' }).click();
    await expect(page.locator('.ic-banner')).toContainText('¡Abrimos!');
    // Sirve a dos clientes escribiendo el sabor que piden (en el nivel 1, una bola cada uno).
    for (let served = 1; served <= 2; served++) {
      const order = page.locator('.ic-customer:not(.is-arriving):not(.is-leaving):not(.is-served) .ic-item.is-current .ic-word').first();
      await expect(order).toBeVisible({ timeout: 15_000 });
      await page.keyboard.type((await order.textContent())!, { delay: 90 });
      await expect(page.locator('.ic-customer.is-served')).not.toHaveCount(0);
      await expect(page.locator('.game-hud')).not.toContainText('Propinas0');
    }
    // Sin escribir más, tres clientes se cansan de esperar y la heladería cierra.
    await expect(page.locator('.game-highlight')).toContainText('Clientes servidos: 2', { timeout: 90_000 });
    await expect(page.locator('.game-board .podium-list')).toContainText(username);
  });

  test('cierre de sesión', async ({ page }) => {
    await registerUser(page);
    await page.locator('.account-trigger').click();
    await page.getByRole('menuitem', { name: 'Cerrar sesión' }).click();
    await expect(page.getByRole('link', { name: 'Entrar' })).toBeVisible();
  });
});

test.describe('administración', () => {
  test('el superadmin gestiona contenido y configuración', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel('Usuario o email').fill(E2E_ADMIN.username);
    await page.getByLabel('Contraseña').fill(E2E_ADMIN.password);
    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect(page.locator('.account-trigger')).toBeVisible();

    await page.goto('/admin');
    await expect(page.getByRole('heading', { name: 'Administración' })).toBeVisible();
    await expect(page.locator('.stat-tile', { hasText: 'Lecciones' }).locator('.stat-value')).toHaveText('60');

    await page.getByRole('tab', { name: 'Usuarios' }).click();
    await expect(page.getByRole('link', { name: E2E_ADMIN.username })).toBeVisible();
    await expect(page.getByText('e***@manitype.test').first()).toBeVisible();

    await page.getByRole('tab', { name: 'Contenido' }).click();
    await expect(page.locator('.admin-page tbody tr').first()).toBeVisible();

    await page.getByRole('tab', { name: 'Configuración' }).click();
    await page.getByLabel('Anuncio en la portada').fill('Nueva temporada de desafíos');
    await page.getByRole('button', { name: 'Guardar' }).click();
    await expect(page.getByText('Cambios guardados')).toBeVisible();
    await page.goto('/');
    await expect(page.locator('.announcement')).toHaveText('Nueva temporada de desafíos');

    await page.goto('/admin');
    await page.getByRole('tab', { name: 'Configuración' }).click();
    await page.getByLabel('Anuncio en la portada').fill('');
    await page.getByRole('button', { name: 'Guardar' }).click();
    await expect(page.getByText('Cambios guardados')).toBeVisible();
  });

  test('un usuario normal no ve el panel', async ({ page }) => {
    await registerUser(page);
    await page.goto('/admin');
    await expect(page.getByRole('heading', { name: 'No tienes permisos para esta sección.' })).toBeVisible();
  });
});
