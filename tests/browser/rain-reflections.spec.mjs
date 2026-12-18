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
  await requireWebGpu(page);
  const {read, errors} = await open(page, '&reflections=fast');
  const snapshot = await read();
  expect(snapshot.backend).toBe('webgpu');
  expect(snapshot.rainReflections).toBe('active');
  await selectGraphicsQuality(page, 'low');
  await expect.poll(async () => (await read()).rainReflections).toBe('idle');
  expect(errors).toEqual([]);
});

async function requireWebGpu(page) {
  await page.goto('/models/manifest.json');
  const allowSoftware = process.env.OPENVICE_TEST_SOFTWARE_WEBGPU === '1';
  const supported = await page.evaluate(async allowSoftware => {
    const adapter = await navigator.gpu?.requestAdapter();
    return Boolean(adapter && (allowSoftware || adapter.info?.isFallbackAdapter === false));
  }, allowSoftware);
  test.skip(!supported, 'No usable WebGPU adapter on this host.');
}

test('F073 the SSR preview retains the dry exterior before and after a shower', async ({page}) => {
  test.setTimeout(150000);
  await requireWebGpu(page);
  await page.setViewportSize({width: 640, height: 480});
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await page.addInitScript(() => {
    let time = 0, id = 0;
    const pending = new Map();
    window.requestAnimationFrame = cb => { pending.set(++id, cb); return id; };
    window.cancelAnimationFrame = key => pending.delete(key);
    window.stepRainPreview = count => {
      for (let i = 0; i < count; ++i) {
        time += 125;
        const batch = [...pending.values()];
        pending.clear();
        for (const next of batch) next(time);
      }
    };
  });

  async function start(query = '') {
    await page.goto('/?inspect=1&start=crossing&time=day&quality=high&weather=cycle' + query);
    await expect(page.locator('#scene-status')).toHaveAttribute('data-state', 'running');
  }

  const step = (count, capture = false) => page.evaluate(({count, capture}) => {
    window.stepRainPreview(count);
    const s = JSON.parse(document.querySelector('#scene-diagnostics').textContent);
    let pixels;
    if (capture) {
      const probe = document.createElement('canvas');
      probe.width = 64;
      probe.height = 48;
      const ctx = probe.getContext('2d');
      ctx.drawImage(document.querySelector('#world-view canvas'), 0, 0, 64, 48);
      pixels = [...ctx.getImageData(0, 0, 64, 48).data];
    }
    return {backend: s.backend, time: s.weather.outdoorSeconds, mode: s.rainReflections,
      precipitation: s.weather.precipitation, opacity: s.rainPuddles.opacity, pixels};
  }, {count, capture});

  await start();
  const reference = await step(5,true);
  expect(reference.opacity).toBe(0);
  expect(reference.backend).toBe('webgpu');
  expect(new Set(reference.pixels).size).toBeGreaterThan(32);

  await start('&reflections=fast');
  const before = await step(5,true);
  expect(before.opacity).toBe(0);
  expect(before.mode).toBe('idle');
  const difference = pixels => pixels.reduce((sum, value, i) =>
    sum + Math.abs(value - reference.pixels[i]), 0) / pixels.length;
  expect(difference(before.pixels)).toBeLessThan(3);

  let cursor = before;
  for (let i = 0; i < 10 && cursor.time < 8; ++i) cursor = await step(12);
  expect(cursor.precipitation).toBeGreaterThan(.9);
  expect(cursor.opacity).toBe(1);
  expect(cursor.mode).toBe('active');

  for (let i = 0; i < 42 && cursor.time < 59; ++i) cursor = await step(12);
  const after = await step(1,true);
  expect(after.time).toBeGreaterThanOrEqual(59);
  expect(after.opacity).toBe(0);
  expect(after.mode).toBe('idle');
  expect(difference(after.pixels)).toBeLessThan(3);
  expect(errors).toEqual([]);
});
