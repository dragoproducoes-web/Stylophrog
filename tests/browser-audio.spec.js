import { test, expect } from '@playwright/test';

test('real browser Web Audio graph produces a measurable signal', async ({ page }) => {
  await page.goto('/tests/browser-audio.html');
  await expect.poll(() => page.locator('html').getAttribute('data-result'), { timeout: 8000 }).toBe('pass');
  const result = JSON.parse(await page.locator('#result').textContent());
  expect(result.state).toBe('running');
  expect(result.rms).toBeGreaterThan(0.001);
});

test('keyboard starts a note, glides chromatically, and silences on release', async ({ page }) => {
  await page.goto('/');
  const first = page.locator('#keys [data-midi="48"]');
  const bounds = await first.boundingBox();
  await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height * 0.8);
  await page.mouse.down();
  await expect(page.locator('#status-text')).toHaveText('ÁUDIO ATIVO');
  await expect(page.locator('#note-readout')).toHaveText('C3');
  const next = page.locator('#keys [data-midi="54"]');
  const nextBounds = await next.boundingBox();
  await page.mouse.move(nextBounds.x + nextBounds.width / 2, nextBounds.y + nextBounds.height * 0.8, { steps: 5 });
  await expect(page.locator('#note-readout')).toHaveText('F♯3');
  await page.mouse.up();
  await expect(page.locator('#note-readout')).toHaveText('— —');
});


test('keyboard renders two complete chromatic octaves with white and black keys', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#keys .key')).toHaveCount(24);
  await expect(page.locator('#keys .key.natural')).toHaveCount(14);
  await expect(page.locator('#keys .key.sharp')).toHaveCount(10);
  await expect(page.locator('#keys [data-midi="48"]')).toHaveAttribute('aria-label', 'C3');
  await expect(page.locator('#keys [data-midi="71"]')).toHaveAttribute('aria-label', 'B4');
});

test('black-key hit testing and two-octave glide work without interrupting the voice', async ({ page }) => {
  await page.goto('/');
  const cSharp = page.locator('#keys [data-midi="49"]');
  const bounds = await cSharp.boundingBox();
  await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
  await page.mouse.down();
  await expect(page.locator('#note-readout')).toHaveText('C♯3');
  const b4 = page.locator('#keys [data-midi="71"]');
  const end = await b4.boundingBox();
  await page.mouse.move(end.x + end.width / 2, end.y + end.height / 2, { steps: 8 });
  await expect(page.locator('#note-readout')).toHaveText('B4');
  await page.mouse.up();
  await expect(page.locator('#note-readout')).toHaveText('— —');
});

test('tuning knob selects 432 Hz and bend range is adjustable', async ({ page }) => {
  await page.goto('/');
  const tuning = page.locator('#tuning-knob');
  await tuning.focus();
  for (let i = 0; i < 8; i++) await page.keyboard.press('ArrowLeft');
  await expect(page.locator('#tuning-value')).toHaveText('432 Hz');
  await page.locator('#bend-range').fill('7');
  await expect(page.locator('#bend-range-value')).toHaveText('±7 st');
});

test('portrait viewport displays a rotate-device prompt', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.locator('#rotate-overlay')).toBeVisible();
});

test('pitch bend wheel returns to zero when the finger is released', async ({ page }) => {
  await page.goto('/');
  const wheel = page.locator('#pitch-bend');
  await wheel.evaluate(el => {
    el.value = '100';
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
  });
  await expect(page.locator('#bend-value')).toHaveText('0.0 st');
  await expect(wheel).toHaveValue('0');
});

test('releasing the keyboard also recenters an in-progress pitch bend', async ({ page }) => {
  await page.goto('/');
  const first = page.locator('#keys [data-midi="48"]');
  const bounds = await first.boundingBox();
  await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height * 0.8);
  await page.mouse.down();
  const wheel = page.locator('#pitch-bend');
  await wheel.evaluate(el => {
    el.value = '100';
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await expect(page.locator('#bend-value')).toHaveText('+2.0 st');
  await page.mouse.up();
  await expect(page.locator('#bend-value')).toHaveText('0.0 st');
  await expect(wheel).toHaveValue('0');
});
