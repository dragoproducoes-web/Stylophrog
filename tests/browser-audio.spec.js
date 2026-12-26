import { test, expect } from '@playwright/test';

test('real browser Web Audio graph produces a measurable signal', async ({ page }) => {
  await page.goto('/tests/browser-audio.html');
  await expect.poll(() => page.locator('html').getAttribute('data-result'), { timeout: 8000 }).toBe('pass');
  const result = JSON.parse(await page.locator('#result').textContent());
  expect(result.state).toBe('running');
  expect(result.rms).toBeGreaterThan(0.001);
});

test('touch strip starts a note, glides, and silences on release', async ({ page }) => {
  await page.goto('/');
  const strip = page.locator('#pitch-strip');
  const bounds = await strip.boundingBox();
  await page.mouse.move(bounds.x + bounds.width * 0.08, bounds.y + bounds.height * 0.5);
  await page.mouse.down();
  await expect(page.locator('#status-text')).toHaveText('ÁUDIO ATIVO');
  await expect(page.locator('#note-readout')).toHaveText('C3');
  await page.mouse.move(bounds.x + bounds.width * 0.58, bounds.y + bounds.height * 0.5, { steps: 5 });
  await expect(page.locator('#note-readout')).toHaveText('F♯3');
  await page.mouse.up();
  await expect(page.locator('#note-readout')).toHaveText('— —');
});