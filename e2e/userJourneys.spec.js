import { test, expect } from '@playwright/test';
import { encodeReplayPayload } from '../src/utils/smartCube/replayCodec.js';

function attachHealthMonitor(page) {
  const pageErrors = [];
  const consoleErrors = [];
  const failedRequests = [];

  page.on('pageerror', (err) => {
    pageErrors.push(err?.message || String(err));
  });

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text());
    }
  });

  page.on('requestfailed', (req) => {
    failedRequests.push(`${req.method()} ${req.url()} (${req.failure()?.errorText || 'failed'})`);
  });

  page.on('response', (res) => {
    const url = res.url();
    if (res.status() >= 400 && !url.includes('favicon.ico')) {
      failedRequests.push(`${res.status()} ${url}`);
    }
  });

  return {
    assertHealthy() {
      expect(pageErrors, `Unexpected pageerror(s): ${pageErrors.join('; ')}`).toEqual([]);
      expect(consoleErrors, `Unexpected console.error(s): ${consoleErrors.join('; ')}`).toEqual([]);
      expect(
        failedRequests.filter((r) => r.includes('search-worker-entry.js') || /\b(404|500)\b/.test(r)),
        `Unexpected failed network requests: ${failedRequests.join('; ')}`
      ).toEqual([]);
    },
  };
}

async function assertNoHorizontalOverflow(page) {
  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.innerWidth);
}

test.describe('Parcours utilisateurs FR & EN (Desktop & Mobile)', () => {
  test('Accueil (/ & /en/), Menu Jouer (/play avec 4x DeferredMiniCube) et Paramètres persistants', async ({ page }) => {
    const monitor = attachHealthMonitor(page);

    // 1. Accueil FR & EN + métadonnées SEO (canonical, hreflang x-default, JSON-LD)
    await page.goto('/');
    await expect(page.locator('h1.main-menu-title')).toHaveText('Cube Studio');
    await expect(page.locator('a[href="/play/"]')).toBeVisible();
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', 'https://cube.noullez.com/');
    await expect(page.locator('link[rel="alternate"][hreflang="x-default"]')).toHaveAttribute('href', 'https://cube.noullez.com/en/');
    await expect(page.locator('script#seo-jsonld')).toHaveCount(1);

    await page.goto('/en/');
    await expect(page.locator('h1.main-menu-title')).toHaveText('Cube Studio');
    await expect(page.locator('a[href="/en/play/"]')).toBeVisible();
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', 'https://cube.noullez.com/en/');

    // 2. Menu /play avec les 4 cubes (2x2..5x5) et DeferredMiniCube
    await page.goto('/play');
    await expect(page.locator('.cube-select-card')).toHaveCount(6);
    await expect(page.locator('.mini-cube-container')).toHaveCount(6);
    // Vérifier qu'au moins un mini-cube 3D ou placeholder centré est rendu sans erreur
    await expect(page.locator('.cube-select-card').first()).toBeVisible();

    // 3. Paramètres (/settings) + persistance après rechargement
    await page.goto('/settings');
    await expect(page.locator('canvas')).toBeVisible();
    const hollowBtn = page.locator('.settings-segment-btn', { hasText: /Sans noyau|Core hidden/i });
    await hollowBtn.click();
    await expect(hollowBtn).toHaveClass(/active/);

    await page.reload();
    await expect(page.locator('.settings-segment-btn', { hasText: /Sans noyau|Core hidden/i })).toHaveClass(/active/);

    // 4. Vérification mobile (390x844) sans débordement horizontal
    await page.setViewportSize({ width: 390, height: 844 });
    for (const route of ['/en/', '/play', '/settings']) {
      await page.goto(route);
      await expect(page.locator('main, .settings-page').first()).toBeVisible();
      await assertNoHorizontalOverflow(page);
    }

    monitor.assertHealthy();
  });

  test('Cube virtuel 3x3 & 5x5 : mélange instantané + mouvement immédiat + i18n EN', async ({ page }) => {
    const monitor = attachHealthMonitor(page);

    // FR 3x3 : mélanger puis jouer immédiatement un coup sans blocage
    await page.goto('/play/3x3');
    await expect(page.locator('canvas')).toBeVisible();

    const shuffleBtn = page.locator('header.header button.shuffle-btn', { hasText: /Mélanger/i });
    await shuffleBtn.click();
    await expect(shuffleBtn).toBeEnabled({ timeout: 15000 });

    await page.locator('.controls-layer button', { hasText: /^R$/ }).click();
    await expect(page.locator('.moves-count')).toContainText('1');

    // EN 3x3 : bouton History localisé
    await page.goto('/en/play/3x3');
    await expect(page.locator('header.header button', { hasText: /^History/ })).toBeVisible();

    // 5x5 : mélanger et vérifier le coup immédiat + mobile overflow
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/play/5x5');
    await expect(page.locator('canvas')).toBeVisible();
    const shuffle5 = page.locator('header.header button.shuffle-btn', { hasText: /Mélanger/i });
    await shuffle5.click();
    await expect(shuffle5).toBeEnabled({ timeout: 20000 });
    await assertNoHorizontalOverflow(page);

    monitor.assertHealthy();
  });

  test('SmartCube (/play/smart-cube) : scramble initial & modale MAC (ouverture, Escape, Oublier)', async ({ page }) => {
    const monitor = attachHealthMonitor(page);

    await page.addInitScript(() => {
      localStorage.setItem('gan_smart_cube_mac', 'AA:BB:CC:DD:EE:FF');
      Object.defineProperty(navigator, 'bluetooth', {
        value: {
          requestDevice: async () => {
            throw new Error('Bluetooth test cancel');
          },
        },
        configurable: true,
      });
    });

    await page.goto('/play/smart-cube');
    await expect(page.locator('canvas')).toBeVisible();

    // Attendre que le scramble initial random-state soit prêt
    await expect(page.getByText(/Génération du mélange|Generating scramble/i)).toHaveCount(0, {
      timeout: 15000,
    });

    // Ouvrir la modale MAC via le bouton MAC après tentative de connexion, ou directement
    const connectBtn = page.locator('header button', { hasText: /Connecter|Connect/i });
    await connectBtn.click();

    // Tester aussi le bouton Réessayer / Retry dans la bannière d'erreur BLE (ne doit pas émettre de pageerror)
    const retryBleBtn = page.locator('button', { hasText: /Réessayer|Retry/i });
    if (await retryBleBtn.isVisible({ timeout: 3000 }).catch(() => false)) {
      await retryBleBtn.click();
    }

    // Si une erreur BLE apparaît (MAC déjà mémorisée), cliquer sur "Modifier l’adresse MAC" / "MAC"
    const macTrigger = page.locator('button', { hasText: /adresse MAC|MAC/i }).first();
    if (await macTrigger.isVisible({ timeout: 3000 }).catch(() => false)) {
      await macTrigger.click();
    }

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();

    // Escape ferme la modale
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();

    // Rouvrir et cliquer sur "Oublier l'adresse"
    if (await macTrigger.isVisible().catch(() => false)) {
      await macTrigger.click();
    } else {
      await connectBtn.click();
    }
    await expect(dialog).toBeVisible();
    const forgetBtn = dialog.locator('button', { hasText: /Oublier|Forget/i });
    await expect(forgetBtn).toBeVisible();
    await forgetBtn.click();
    await expect(dialog.locator('input[type="text"]')).toHaveValue('');

    monitor.assertHealthy();
  });

  test('Replay partagé EN (/en/smart-cube/replay?d=...) : UI anglaise & lecture pas à pas', async ({ page }) => {
    const monitor = attachHealthMonitor(page);

    const token = await encodeReplayPayload({
      scramble: "R U R' U'",
      moves: "U R U' R'",
      elapsedMs: 1200,
      moveTimings: [
        { move: 'U', stepTime: 250 },
        { move: 'R', stepTime: 300 },
        { move: "U'", stepTime: 300 },
        { move: "R'", stepTime: 350 },
      ],
    });

    await page.goto(`/en/smart-cube/replay?d=${encodeURIComponent(token)}`);
    await expect(page.locator('canvas')).toBeVisible();

    // Vérifier que les libellés du ReplayPlayer sont bien en anglais
    await expect(page.getByText('0 / 4')).toBeVisible();
    await expect(page.getByText('Glisser pour orienter')).toHaveCount(0);
    await expect(page.getByText('Temps réel')).toHaveCount(0);

    // Navigation pas à pas (+1, -1, End, Home)
    await page.getByRole('button', { name: /\+1|next move/i }).click();
    await expect(page.getByText('1 / 4')).toBeVisible();

    await page.getByRole('button', { name: /-1|previous move/i }).click();
    await expect(page.getByText('0 / 4')).toBeVisible();

    await page.keyboard.press('End');
    await expect(page.getByText('4 / 4')).toBeVisible();

    await page.keyboard.press('Home');
    await expect(page.getByText('0 / 4')).toBeVisible();

    // Vérifier mobile sans débordement
    await page.setViewportSize({ width: 390, height: 844 });
    await assertNoHorizontalOverflow(page);

    monitor.assertHealthy();
  });

  test('Algos (/algos/3x3/cfop/pll) & modale de démonstration 3D', async ({ page }) => {
    const monitor = attachHealthMonitor(page);

    await page.goto('/algos/3x3/cfop/pll');
    const demoBtn = page.locator('.trainer-algo-card .card-mini-btn', { hasText: /Démonstration 3D|3D demo/i }).first();
    await expect(demoBtn).toBeVisible();
    await demoBtn.click();

    await expect(page.locator('.algo-modal-canvas-wrapper canvas')).toBeVisible();
    await page.locator('.algo-player-controls .player-btn', { hasText: /Suivant|Next/i }).click();
    await expect(page.locator('.canvas-step-pill')).toContainText('1 /');

    // Fermer la modale
    await page.locator('.algo-modal-close, button[aria-label*="Fermer" i], button[aria-label*="Close" i]').first().click();

    // Mobile 390x844
    await page.setViewportSize({ width: 390, height: 844 });
    await assertNoHorizontalOverflow(page);

    monitor.assertHealthy();
  });
});
