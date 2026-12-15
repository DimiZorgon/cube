import { test, expect } from '@playwright/test';

test.describe('Parcours Cube Virtuel E2E', () => {
  test('lance une session 3x3 et résout un cas avec arrêt automatique du chrono', async ({ page }) => {
    // 1. Ouvrir la session de jeu 3x3
    await page.goto('/play/3x3');
    await expect(page.locator('canvas')).toBeVisible();

    // 2. Ouvrir un cas d'entraînement 3x3 court (f2l_4 : R U R') pour exécuter une résolution complète
    await page.goto('/algos/3x3/cfop/test/f2l_4');
    await expect(page.locator('canvas')).toBeVisible();

    const timerEl = page.locator('.timer');
    await expect(timerEl).toHaveText('00:00.00');

    // Exécuter R, U, R' via les boutons de contrôle
    await page.locator('.controls-layer button', { hasText: /^R$/ }).click();
    await page.waitForTimeout(150);
    await page.locator('.controls-layer button', { hasText: /^U$/ }).click();
    await page.waitForTimeout(150);
    await page.locator('.controls-layer button', { hasText: /^R'$/ }).click();

    // Vérifier que le chrono s'est arrêté sur un temps non nul et que le bandeau de victoire apparaît
    await expect(page.locator('.solved-banner-modal')).toBeVisible();
    await expect(timerEl).toHaveText(/\d{2}:\d{2}\.\d{2}/);
    await expect(timerEl).not.toHaveText('00:00.00');
  });
});
