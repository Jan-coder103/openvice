import { test, expect } from '@playwright/test';

test('production loads the manifest, models, WASM and played audio under its public base', async ({page}) => {
  test.setTimeout(60_000);
  const base = process.env.OPENVICE_TEST_PUBLIC_BASE ?? '/';
  const requests = [];
  const failures = [];
  page.on('response', r => {
    const path = new URL(r.url()).pathname;
    requests.push(path);
    if (!r.ok()) failures.push([path,r.status()]);
  });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    const NativeAudio = window.Audio;
    window.publicBaseVoices = [];
    window.Audio = class extends NativeAudio {
      constructor(...args) { super(...args); window.publicBaseVoices.push(this); }
    };
  });
  await page.goto(base + '?inspect=1&start=beach&quality=low&backend=webgl2');
  const status = page.locator('#scene-status');
  await expect(status).toHaveAttribute('data-state', /^(running|failed)$/, {timeout:20_000});
  if (await status.getAttribute('data-state') === 'failed')
    test.skip(!await page.evaluate(() => Boolean(document.createElement('canvas').getContext('webgl2'))), 'WebGL 2 unavailable.');
  await expect(status).toHaveAttribute('data-state', 'running');
  await expect.poll(() => requests.some(path => path.startsWith(base+'models/') && path.endsWith('.glb'))).toBe(true);
  await page.keyboard.press('Space');
  await expect.poll(() => page.evaluate(base => window.publicBaseVoices.some(voice =>
    voice.src && new URL(voice.src).pathname.startsWith(base+'audio/') && voice.currentTime > .05),base)).toBe(true);
  expect(requests).toContain(base+'models/manifest.json');
  expect(requests.some(path => path.startsWith(base+'assets/') && path.endsWith('.wasm'))).toBe(true);
  expect(requests.filter(path=>/\/(models|audio|assets)\//.test(path)).every(path=>path.startsWith(base))).toBe(true);
  expect(failures).toEqual([]);
  expect(errors).toEqual([]);
});
