import { test, expect } from '@playwright/test';

test('F055 plays procedural footsteps and coastal ambience, then releases all media', async ({ page }) => {
  test.setTimeout(180_000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    window.__audioVoices = [];
    window.__proceduralStarts = 0;
    const nativeCreateBufferSource = AudioContext.prototype.createBufferSource;
    AudioContext.prototype.createBufferSource = function (...args) {
      const source = nativeCreateBufferSource.apply(this, args);
      const nativeStart = source.start.bind(source);
      source.start = (...startArgs) => { window.__proceduralStarts++; return nativeStart(...startArgs); };
      return source;
    };
    const NativeAudio = window.Audio;
    window.Audio = class extends NativeAudio {
      constructor(...args) { super(...args); window.__audioVoices.push(this); }
    };
  });
  await page.goto('/?inspect=1&start=beach&backend=webgl2&quality=balanced');
  const status = page.locator('#scene-status');
  await expect(status).toHaveAttribute('data-state', /^(running|failed)$/);
  if (await status.getAttribute('data-state') === 'failed') {
    test.skip(!await page.evaluate(() => Boolean(document.createElement('canvas').getContext('webgl2'))),
      'WebGL 2 unavailable on this host.');
  }
  await expect(status).toHaveAttribute('data-state', 'running');
  await expect(page.getByRole('group', { name: 'Audio controls' })).toBeVisible();
  await page.keyboard.down('w');
  await expect.poll(async () => page.evaluate(() => window.__audioVoices.some(voice => voice.loop
    && voice.src.endsWith('/waves_background_noise.mp3') && voice.currentTime > .05))).toBe(true);
  await expect.poll(async () => page.evaluate(() => window.__audioVoices.some(voice => voice.loop
    && voice.src.endsWith('/seagull_with_background.mp3') && voice.currentTime > .05))).toBe(true);
  await expect.poll(async () => page.evaluate(() => window.__proceduralStarts)).toBeGreaterThan(0);
  expect(await page.evaluate(() => window.__audioVoices.some(voice =>
    voice.src.endsWith('/foot_steps_hard_ground_looped.wav')))).toBe(false);
  const walkStarts = await page.evaluate(() => window.__proceduralStarts);
  await page.keyboard.down('Shift');
  await expect.poll(async () => page.evaluate(() => window.__proceduralStarts))
    .toBeGreaterThan(walkStarts);
  await page.keyboard.up('Shift');
  await page.keyboard.up('w');
  await page.waitForTimeout(250);
  const stoppedStarts = await page.evaluate(() => window.__proceduralStarts);
  await page.waitForTimeout(750);
  expect(await page.evaluate(() => window.__proceduralStarts)).toBe(stoppedStarts);

  await page.keyboard.down('q');
  const wheel = page.locator('.combat-wheel');
  await expect(wheel).toBeVisible();
  await wheel.locator('[data-slot=pistol]').click();
  await page.keyboard.up('q');
  await page.mouse.move(900, 350);
  await page.mouse.click(900, 350);
  await expect.poll(async () => page.evaluate(() => window.__audioVoices.some(voice => !voice.loop
    && voice.src.endsWith('/gun_shot.wav') && voice.currentTime > .05))).toBe(true);

  await page.getByRole('button', { name: 'Mute game sounds' }).click();
  await expect(page.getByRole('button', { name: 'Unmute game sounds' })).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate(() => window.__audioVoices.filter(voice => !voice.paused).every(voice => voice.volume === 0))).toBe(true);
  await page.getByRole('button', { name: 'Unmute game sounds' }).click();

  await page.locator('#stop-scene').click();
  await expect(status).toHaveAttribute('data-state', 'stopped');
  expect(await page.evaluate(() => window.__audioVoices.every(voice => voice.paused && voice.src === ''))).toBe(true);
  await expect(page.locator('#audio-controls')).toHaveCount(0);
  expect(errors).toEqual([]);
});
