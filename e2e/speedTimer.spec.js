import { test, expect } from '@playwright/test';
import fs from 'node:fs/promises';

test.describe('SpeedTimer E2E', () => {
  test('démarre et arrête le chrono à la barre Espace et applique +2 / DNF', async ({ page }) => {
    await page.goto('/timer');
    await expect(page.locator('.cstimer-arena')).toBeVisible();

    const scrambleEl = page.locator('.cstimer-scramble-text');
    await expect(scrambleEl).toHaveAttribute('aria-busy', 'false', { timeout: 15000 });
    await expect(scrambleEl).toHaveText(/\S+/);

    // Maintenir Espace > 300ms pour passer en état ready, puis relâcher pour démarrer
    await page.keyboard.down('Space');
    await page.waitForTimeout(400);
    await page.keyboard.up('Space');

    // Laisser tourner ~250ms puis stopper avec Espace
    await page.waitForTimeout(250);
    await page.keyboard.press('Space');

    const firstHistTime = page.locator('.cstimer-history-table .hist-time').first();
    await expect(firstHistTime).toHaveText(/\d+\.\d{2}/);

    // Appliquer +2 sur le premier solve de l'historique
    await page.locator('.cstimer-history-table .hist-pen-btn', { hasText: '+2' }).first().click();
    await expect(firstHistTime).toContainText('+');

    // Appliquer DNF
    await page.locator('.cstimer-history-table .hist-pen-btn.dnf').first().click();
    await expect(firstHistTime).toHaveText('DNF');
  });

  test('calcule ao5 / ao12 et exporte la session au format csTimer', async ({ page }) => {
    await page.addInitScript(() => {
      const solves = Array.from({ length: 12 }, (_, i) => ({
        id: `seed-${i}`,
        time: 10000 + i * 200,
        penalty: i === 0 ? '+2' : i === 1 ? 'DNF' : null,
        scramble: "R U R' U'",
        date: '12:00',
      }));
      localStorage.setItem('rubiks_cstimer_sessions_v1', JSON.stringify({ '3x3x3_s1': solves }));
    });

    await page.goto('/timer');

    // Vérifier que les métriques ao5 et ao12 sont affichées dans le tableau récapitulatif
    const summaryTable = page.locator('.cstimer-summary-table');
    await expect(summaryTable).toContainText('ao5');
    await expect(summaryTable).toContainText('ao12');

    // Déclencher l'export csTimer et lire le fichier JSON téléchargé
    const downloadPromise = page.waitForEvent('download');
    await page.locator('button[title*="csTimer" i]').click();
    const download = await downloadPromise;

    expect(download.suggestedFilename()).toMatch(/^cstimer_export_3x3x3_session1_\d+\.json$/);
    const filePath = await download.path();
    const content = JSON.parse(await fs.readFile(filePath, 'utf-8'));

    expect(content.session1).toHaveLength(12);
    expect(content.session1[11][0][0]).toBe(2000); // +2 (plus récent en fin de tableau csTimer)
    expect(content.session1[10][0][0]).toBe(-1);   // DNF
    expect(content.properties.sessionData).toContain('Session 1');
  });

  test('bascule en 4x4 et 5x5 sur /en/timer, résout à Espace et exporte', async ({ page }) => {
    await page.goto('/en/timer');
    const scrambleEl = page.locator('.cstimer-scramble-text');
    await expect(scrambleEl).toHaveAttribute('aria-busy', 'false', { timeout: 15000 });

    const puzzleSelect = page.locator('header.cstimer-scramble-bar select.cstimer-select');
    await puzzleSelect.selectOption('4x4x4');
    await expect(scrambleEl).toHaveAttribute('aria-busy', 'false', { timeout: 15000 });
    await expect(scrambleEl).toHaveText(/\S+/);

    await puzzleSelect.selectOption('5x5x5');
    await expect(scrambleEl).toHaveAttribute('aria-busy', 'false', { timeout: 15000 });
    await expect(scrambleEl).toHaveText(/\S+/);

    // Résolution 5x5 à la barre Espace
    await page.keyboard.down('Space');
    await page.waitForTimeout(380);
    await page.keyboard.up('Space');
    await page.waitForTimeout(150);
    await page.keyboard.press('Space');

    await expect(page.locator('.cstimer-history-table .hist-time').first()).toHaveText(/\d+\.\d{2}/);

    const downloadPromise = page.waitForEvent('download');
    await page.locator('button[title*="csTimer" i]').click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/^cstimer_export_5x5x5_session1_\d+\.json$/);
  });
});
