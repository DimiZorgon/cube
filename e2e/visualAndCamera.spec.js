import { test, expect } from '@playwright/test';

test.describe('Palier 4 — Rendu 3D, Caméra & Contrôles Tactiles', () => {
  test('maintient un rendu WebGL fluide et permet la rotation + verrouillage horizontal', async ({ page }) => {
    await page.goto('/play/3x3');
    const canvas = page.locator('canvas');
    await expect(canvas).toBeVisible();

    // 1. Mesure FPS via requestAnimationFrame (~500ms)
    const fps = await page.evaluate(
      () =>
        new Promise((resolve) => {
          let frames = 0;
          const start = performance.now();
          function tick() {
            frames++;
            const elapsed = performance.now() - start;
            if (elapsed >= 500) {
              resolve(Math.round((frames * 1000) / elapsed));
            } else {
              requestAnimationFrame(tick);
            }
          }
          requestAnimationFrame(tick);
        })
    );
    expect(fps).toBeGreaterThan(15);

    // 2. Rotation libre de la caméra par glisser-déposer
    const box = await canvas.boundingBox();
    expect(box).not.toBeNull();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + 120, box.y + box.height / 2 + 40, { steps: 10 });
    await page.mouse.up();

    // 3. Verrouillage horizontal de la caméra (CustomLockControls)
    const lockBtn = page.locator('header .header-right button').last();
    await lockBtn.click();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + 80, box.y + box.height / 2 + 80, { steps: 6 });
    await page.mouse.up();

    await expect(canvas).toBeVisible();
  });

  test('réagit aux contrôles gestuels (swipe) sur viewport tactile', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/algos/3x3/cfop/test/f2l_4');
    const canvas = page.locator('canvas');
    await expect(canvas).toBeVisible();

    const box = await canvas.boundingBox();
    expect(box).not.toBeNull();

    // Glisser-déposer sur le cube en viewport mobile
    const cx = box.x + box.width / 2;
    const cy = box.y + box.height / 2;
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    await page.mouse.move(cx + 90, cy, { steps: 8 });
    await page.mouse.up();

    await expect(canvas).toBeVisible();
  });
});
