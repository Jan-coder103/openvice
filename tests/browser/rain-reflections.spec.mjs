import { selectGraphicsQuality } from './quality-settings.mjs';
import { expect, test } from '@playwright/test';

const wet = '/?inspect=1&start=crossing&time=day&quality=high&weather=drying';

async function open(page, query) {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await page.goto(wet + query);
  const status = page.locator('#scene-status');
  await expect(status).toHaveAttribute('data-state', /^(running|failed)$/, { timeout: 35000 });
  if (await status.getAttribute('data-state') === 'failed')
    test.skip(!await page.evaluate(() => Boolean(document.createElement('canvas').getContext('webgl2'))), 'No WebGL 2.');
  await expect(status).toHaveAttribute('data-state', 'running');
  const read = () => page.locator('#scene-diagnostics').evaluate(out => JSON.parse(out.textContent));
  await expect.poll(async () => (await read()).frames).toBeGreaterThan(5);
  return { read, errors };
}

test('F073 the fast-reflection opt-in preserves ordinary puddles on the WebGL 2 fallback', async ({page}) => {
  test.setTimeout(80000);
  const { read, errors } = await open(page, '&backend=webgl2&reflections=fast');
  const wet = await read();
  expect(wet.backend).toBe('webgl2');
  expect(wet.rainReflections).toBe('fallback');
  expect(wet.rainPuddles.opacity).toBe(1);
  expect(errors).toEqual([]);
});

test('F073 the WebGPU preview activates only for wet terrain and can be disabled', async ({page}) => {
  test.setTimeout(90000);
  // Only an actual hardware adapter should run this check. Software WebGPU can
  // lose its device even in the stock exterior renderer.
  await page.goto('/models/manifest.json');
  const hardware = await page.evaluate(async () => {
    const adapter = await navigator.gpu?.requestAdapter();
    return adapter?.info?.isFallbackAdapter === false;
  });
  test.skip(!hardware, 'No native WebGPU adapter on this host.');
  const {read, errors} = await open(page, '&reflections=fast');
  const snapshot = await read();
  expect(snapshot.backend).toBe('webgpu');
  expect(snapshot.rainReflections).toBe('active');
  await selectGraphicsQuality(page, 'low');
  await expect.poll(async () => (await read()).rainReflections).toBe('idle');
  expect(errors).toEqual([]);
});
