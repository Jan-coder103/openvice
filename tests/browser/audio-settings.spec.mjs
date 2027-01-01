import { test, expect } from '@playwright/test';

test('F096 Escape settings persist four category levels and change a running engine bus', async ({ page }) => {
  test.setTimeout(180_000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewportSize({ width: 923, height: 411 });
  await page.addInitScript(() => {
    if (!localStorage.getItem('openvice.audio.inspection'))
      localStorage.setItem('openvice.audio.inspection', JSON.stringify({ volume: .45, muted: false }));
    let time = 0, index = 0;
    const queued = new Map();
    window.requestAnimationFrame = callback => { queued.set(++index, callback); return index; };
    window.cancelAnimationFrame = id => queued.delete(id);
    window.settingsFrames = n => {
      for (let frame = 0; frame < n; frame++) {
        time += 1000 / 30;
        const callbacks = [...queued.values()]; queued.clear();
        for (const callback of callbacks) callback(time);
      }
    };
    window.settingsGains = [];
    const createGain = AudioContext.prototype.createGain;
    AudioContext.prototype.createGain = function () {
      const node = createGain.call(this);
      const connect = node.connect.bind(node);
      node.destinations = [];
      node.connect = (destination, ...args) => { node.destinations.push(destination); return connect(destination, ...args); };
      window.settingsGains.push(node);
      return node;
    };
  });
  const frames = n => page.evaluate(n => window.settingsFrames(n), n);
  const status = page.locator('#scene-status');
  const read = () => page.locator('#scene-diagnostics').evaluate(out => JSON.parse(out.textContent));
  const ready = async () => {
    await expect(status).toHaveAttribute('data-state', 'running', { timeout: 30_000 });
    await frames(6);
    await page.locator('#developer-menu').evaluate(menu => { menu.open = false; });
  };
  const settings = page.getByRole('dialog', { name: 'Settings', exact: true });
  const openSettings = async () => {
    await page.keyboard.press('Escape');
    await page.getByRole('dialog', { name: 'Paused' }).getByRole('button', { name: 'Settings', exact: true }).click();
  };
  const resume = async () => {
    await page.keyboard.press('Escape');
    await page.getByRole('dialog', { name: 'Paused' }).getByRole('button', { name: 'Resume', exact: true }).click();
    await frames(2);
  };
  await page.goto('/?inspect=1&save=1&missions=1&start=parking&backend=webgl2&quality=balanced');
  await ready();
  await openSettings();
  await expect(settings.getByRole('slider')).toHaveCount(5);
  await expect(settings.getByRole('slider', { name: 'Volume', exact: true })).toHaveValue('0.45');
  // Shared settings panel (D-203): 0-1 sliders and an aria-pressed mute
  // button, identical in the original and city pause shells.
  await expect(settings.getByRole('slider', { name: 'Volume', exact: true }))
    .toHaveAttribute('max', '1');
  await expect(settings.getByRole('slider', { name: 'Volume', exact: true }))
    .toHaveAttribute('step', '.01');
  await expect(settings.getByRole('button', { name: 'Mute', exact: true }))
    .toHaveAttribute('aria-pressed', 'false');
  const entries = [['Footsteps', .15], ['Engines', .25], ['Siren', .35], ['Gunshots', .55]];
  for (const [label, value] of entries) {
    const slider = settings.getByRole('slider', { name: label, exact: true });
    await expect(slider).toHaveValue('1');
    await slider.fill(String(value));
  }
  await resume();
  const channels = { footsteps: .15, engines: .25, siren: .35, shots: .55 };
  expect((await read()).audio.channels).toEqual(channels);
  await page.keyboard.press('e'); await frames(8);
  await expect.poll(async () => { await frames(1); return (await read()).audio.engineVoices; }, { timeout: 30_000 }).toBe(1);
  expect(await page.evaluate(() => {
    const master = window.settingsGains[0];
    return window.settingsGains.some(node => node.destinations.includes(master) && Math.abs(node.gain.value - .25) < .001);
  })).toBe(true);
  await openSettings();
  await settings.getByRole('slider', { name: 'Engines', exact: true }).fill('0');
  await resume();
  await expect.poll(() => page.evaluate(() => {
    const master = window.settingsGains[0];
    return window.settingsGains.some(node => node.destinations.includes(master) && node.gain.value < .0001);
  })).toBe(true);
  expect((await read()).audio.channels).toEqual({ ...channels, engines: 0 });
  // The separate inspection master control must preserve the category preferences.
  await page.locator('#audio-volume').fill('.8');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('openvice.audio.inspection'))))
    .toEqual({ volume: .8, muted: false, channels: { ...channels, engines: 0 } });
  await page.reload(); await ready(); await openSettings();
  await expect(settings.getByRole('slider', { name: 'Volume', exact: true })).toHaveValue('0.8');
  for (const [label, value] of entries)
    await expect(settings.getByRole('slider', { name: label, exact: true })).toHaveValue(label === 'Engines' ? '0' : String(value));
  await resume();
  await page.keyboard.press('Escape');
  await page.getByRole('dialog', { name: 'Paused' }).getByRole('button', { name: 'Exit', exact: true }).click();
  await expect(status).toHaveAttribute('data-state', 'stopped');
  expect(errors).toEqual([]);
});
