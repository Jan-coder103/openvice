import { test, expect } from '@playwright/test';

test('F055 plays continuous footsteps and coastal ambience, then releases all media', async ({ page }) => {
  test.setTimeout(180_000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    window.__audioVoices = [];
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
    && voice.src.endsWith('/waves_background_noise.wav') && voice.currentTime > .05))).toBe(true);
  await expect.poll(async () => page.evaluate(() => window.__audioVoices.some(voice => voice.loop
    && voice.src.endsWith('/seagull_with_background.mp3') && voice.currentTime > .05))).toBe(true);
  await expect.poll(async () => page.evaluate(() => window.__audioVoices.some(voice => voice.loop
    && voice.src.endsWith('/foot_steps_hard_ground_looped.wav') && voice.currentTime > .05))).toBe(true);
  const feet = await page.evaluate(() => window.__audioVoices.findIndex(voice => voice.src.endsWith('/foot_steps_hard_ground_looped.wav')));
  await expect.poll(async () => page.evaluate(index => window.__audioVoices[index]?.paused, feet)).toBe(false);
  const rate = () => page.evaluate(index => window.__audioVoices[index]?.playbackRate, feet);
  await expect.poll(rate).toBe(1);
  await page.keyboard.down('Shift');
  await expect.poll(rate).toBe(.87);
  await page.keyboard.up('Shift');
  await expect.poll(rate).toBe(1);
  await page.keyboard.up('w');
  await expect.poll(async () => page.evaluate(index => window.__audioVoices[index]?.paused, feet)).toBe(true);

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
