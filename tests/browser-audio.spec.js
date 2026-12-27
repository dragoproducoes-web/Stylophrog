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



test('pitch bend is a round left-side pad with vertical-only spring-return movement', async ({ page }) => {
  await page.goto('/');
  const pad = page.locator('#pitch-bend-pad');
  const padBounds = await pad.boundingBox();
  const keyboardBounds = await page.locator('#pitch-strip').boundingBox();
  expect(Math.abs(padBounds.width - padBounds.height)).toBeLessThan(1);
  expect(padBounds.x + padBounds.width).toBeLessThan(keyboardBounds.x);
  await page.mouse.move(padBounds.x + padBounds.width / 2, padBounds.y + padBounds.height / 2);
  await page.mouse.down();
  await page.mouse.move(padBounds.x + padBounds.width / 2 + 15, padBounds.y + padBounds.height / 2, { steps: 2 });
  await expect(page.locator('#bend-value')).toHaveText('0.0 st');
  await page.locator('#bend-sensitivity').fill('100');
  await page.mouse.move(padBounds.x + padBounds.width / 2 + 15, padBounds.y + padBounds.height / 2 - 39, { steps: 4 });
  await expect(page.locator('#bend-value')).toHaveText('+2.0 st');
  await page.mouse.up();
  await expect(page.locator('#bend-value')).toHaveText('0.0 st');
});

test('left pitch pad and right keyboard keep independent simultaneous pointers', async ({ page }) => {
  await page.goto('/');
  const first = page.locator('#keys [data-midi="48"]');
  const keyBounds = await first.boundingBox();
  const pad = page.locator('#pitch-bend-pad');
  const padBounds = await pad.boundingBox();

  await page.locator('#bend-sensitivity').fill('100');
  await page.evaluate(({ key, wheel }) => {
    document.elementFromPoint(key.x, key.y).dispatchEvent(new PointerEvent('pointerdown', {
      bubbles: true, pointerId: 11, pointerType: 'touch', clientX: key.x, clientY: key.y
    }));
    document.querySelector('#pitch-bend-pad').dispatchEvent(new PointerEvent('pointerdown', {
      bubbles: true, pointerId: 22, pointerType: 'touch', clientX: wheel.x, clientY: wheel.y
    }));
    document.querySelector('#pitch-bend-pad').dispatchEvent(new PointerEvent('pointermove', {
      bubbles: true, pointerId: 22, pointerType: 'touch', clientX: wheel.x, clientY: wheel.y - 39
    }));
  }, {
    key: { x: keyBounds.x + keyBounds.width / 2, y: keyBounds.y + keyBounds.height * 0.8 },
    wheel: { x: padBounds.x + padBounds.width / 2, y: padBounds.y + padBounds.height / 2 }
  });

  await expect(page.locator('#note-readout')).toHaveText('C3');
  await expect(page.locator('#bend-value')).toHaveText('+2.0 st');

  // Releasing the right-hand key must not cancel the left-hand bend.
  await page.locator('#pitch-strip').dispatchEvent('pointerup', { pointerId: 11, pointerType: 'touch' });
  await expect(page.locator('#note-readout')).toHaveText('— —');
  await expect(page.locator('#bend-value')).toHaveText('+2.0 st');

  // Start another note while the left-hand bend is still held.
  await page.locator('#keys [data-midi="48"]').dispatchEvent('pointerdown', {
    pointerId: 12,
    pointerType: 'touch',
    clientX: keyBounds.x + keyBounds.width / 2,
    clientY: keyBounds.y + keyBounds.height * 0.8
  });
  await expect(page.locator('#note-readout')).toHaveText('C3');

  // Releasing the left-hand bend must not release the right-hand note.
  await pad.dispatchEvent('pointerup', { pointerId: 22, pointerType: 'touch' });
  await expect(page.locator('#bend-value')).toHaveText('0.0 st');
  await expect(page.locator('#note-readout')).toHaveText('C3');

  await page.locator('#pitch-strip').dispatchEvent('pointerup', { pointerId: 12, pointerType: 'touch' });
  await expect(page.locator('#note-readout')).toHaveText('— —');
});
test('advanced synthesis panel exposes oscillator, filter, envelope and all four effects', async ({ page }) => {
  await page.goto('/');
  const panel = page.locator('#advanced-synthesis');
  await expect(panel).not.toHaveAttribute('open', '');
  await page.locator('#advanced-synthesis summary').click();
  await expect(panel).toHaveAttribute('open', '');
  await expect(page.locator('#timbre-preset option')).toHaveCount(6);
  await page.locator('#timbre-preset').selectOption('brass');
  await expect(page.locator('#waveform')).toHaveValue('sawtooth');
  await page.locator('#waveform').selectOption('sine');
  await page.locator('#filter-type').selectOption('highpass');
  await page.locator('#distortion').fill('65');
  await page.locator('#chorus').fill('40');
  await page.locator('#reverb').fill('35');
  await page.locator('#delay').fill('50');
  await expect(page.locator('#distortion-value')).toHaveText('65%');
  await expect(page.locator('#chorus-value')).toHaveText('40%');
  await expect(page.locator('#reverb-value')).toHaveText('35%');
  await expect(page.locator('#delay-value')).toHaveText('50%');
});


test('octave selector shifts both keyboard octaves without losing chromatic layout',async({page})=>{await page.goto('/');await page.locator('#octave-select').selectOption('4');await expect(page.locator('#keys .key')).toHaveCount(24);await expect(page.locator('#keys [data-midi="60"]')).toHaveAttribute('aria-label','C4');await expect(page.locator('#keys [data-midi="83"]')).toHaveAttribute('aria-label','B5');await expect(page.locator('#keyboard-range-label span:last-child')).toHaveText('C4 — B5 · 24 SEMITONS');});
test('bend sensitivity changes semitone travel for the same finger movement',async({page})=>{await page.goto('/');await page.locator('#bend-range').fill('12');const pad=page.locator('#pitch-bend-pad'),b=await pad.boundingBox();await page.locator('#bend-sensitivity').fill('100');await pad.dispatchEvent('pointerdown',{pointerId:31,pointerType:'touch',clientX:b.x+b.width/2,clientY:b.y+b.height/2});await pad.dispatchEvent('pointermove',{pointerId:31,pointerType:'touch',clientX:b.x+b.width/2,clientY:b.y+b.height/2-20});const high=Number((await page.locator('#bend-value').textContent()).replace(' st',''));await pad.dispatchEvent('pointerup',{pointerId:31,pointerType:'touch'});await page.locator('#bend-sensitivity').fill('20');await pad.dispatchEvent('pointerdown',{pointerId:32,pointerType:'touch',clientX:b.x+b.width/2,clientY:b.y+b.height/2});await pad.dispatchEvent('pointermove',{pointerId:32,pointerType:'touch',clientX:b.x+b.width/2,clientY:b.y+b.height/2-20});const low=Number((await page.locator('#bend-value').textContent()).replace(' st',''));expect(high).toBeGreaterThan(low);await pad.dispatchEvent('pointerup',{pointerId:32,pointerType:'touch'});});
test('recorder panel exposes record, playback and persistent library controls',async({page})=>{await page.goto('/');await expect(page.locator('#record-toggle')).toContainText('REC');await expect(page.locator('#recording-player')).toBeVisible();await expect(page.locator('#recordings-list')).toContainText('Nenhuma gravação');});

test('recorder captures the master stream and stores a playable take',async({page})=>{
 await page.goto('/');
 await page.locator('#record-toggle').click();
 await expect(page.locator('#recording-status')).toHaveText('GRAVANDO MASTER');
 const key=page.locator('#keys [data-midi="48"]'),b=await key.boundingBox();
 await page.mouse.move(b.x+b.width/2,b.y+b.height*.75);await page.mouse.down();await page.waitForTimeout(700);await page.mouse.up();
 await page.locator('#record-toggle').click();
 await expect(page.locator('#recording-status')).toHaveText('GRAVAÇÃO FINALIZADA');
 await expect(page.locator('#recordings-list .recording-item')).toHaveCount(1,{timeout:5000});
 await expect(page.locator('#recordings-list')).toContainText('SALVAR / COMPARTILHAR');
});


test('optional step sequencer renders note grid, rests, scale catalog and follows keyboard octave',async({page})=>{await page.goto('/');await expect(page.locator('#keys .key')).toHaveCount(24);await page.locator('#sequencer-enabled').check();await page.locator('#sequencer-panel summary').click();await expect(page.locator('#seq-grid tbody tr')).toHaveCount(25);await expect(page.locator('#seq-grid .seq-cell')).toHaveCount(200);await page.locator('#seq-grid button[data-step="0"][data-midi="60"]').click();await page.locator('#seq-grid button[data-step="1"][data-rest="true"]').click();await expect(page.locator('#seq-step-summary')).toContainText('1 notas');await page.locator('#seq-step-count').fill('12');await page.locator('#seq-step-count').dispatchEvent('change');await expect(page.locator('#seq-grid thead th')).toHaveCount(13);await page.locator('#seq-scale-enabled').check();expect(await page.locator('#seq-scale option').count()).toBeGreaterThan(40);await page.locator('#octave-select').selectOption('4');await expect(page.locator('#seq-grid button[data-midi="48"]')).toHaveCount(0);await expect(page.locator('#seq-grid button[data-midi="72"]')).toHaveCount(12);await expect(page.locator('#seq-grid button[data-step="0"][data-midi="72"]')).toHaveClass(/selected/);});
