import { expect, test } from '@playwright/test';

async function setup(page, preset, quality = 'balanced') {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewportSize({ width: 900, height: 600 });
  await page.addInitScript(() => {
    let id = 0, time = 0;
    const pending = new Map();
    window.requestAnimationFrame = cb => { pending.set(++id, cb); return id; };
    window.cancelAnimationFrame = key => pending.delete(key);
    window.stepAtmosphere = count => {
      for (let i = 0; i < count; i++) {
        time += 125;
        const batch = [...pending.values()];
        pending.clear();
        for (const cb of batch) cb(time);
      }
    };
  });
  const read = () => page.locator('#scene-diagnostics').evaluate(out => JSON.parse(out.textContent));
  const tick = (count = 1) => page.evaluate(count => window.stepAtmosphere(count), count);
  const status = page.locator('#scene-status');
  await page.goto(`/?inspect=1&start=crossing&time=day&weather=${preset}&backend=webgl2&quality=${quality}`);
  await expect(status).toHaveAttribute('data-state', /^(running|failed)$/, { timeout: 25000 });
  if (await status.getAttribute('data-state') === 'failed')
    test.skip(!await page.evaluate(() => Boolean(document.createElement('canvas').getContext('webgl2'))), 'No usable WebGL 2.');
  await expect(status).toHaveAttribute('data-state', 'running');
  await page.locator('#developer-menu').evaluate(menu => { menu.open = false; });
  await expect.poll(async () => { await tick(2); return (await read()).physics.steps; }, { timeout: 30_000 }).toBeGreaterThan(1);
  const reach = async target => {
    for (let i = 0; i < 10; i++) {
      const current = (await read()).weather.outdoorSeconds;
      if (current >= target) return;
      await tick(Math.max(1, Math.min(20, Math.ceil((target - current) / .125))));
    }
    throw Error('Outdoor clock did not reach ' + target);
  };
  return { errors, read, reach, tick };
}

test('F089 fog ramps in and out over the real road, keeping its near field and collision intact', async ({page}) => {
  test.setTimeout(180000);
  const { read, reach, errors } = await setup(page, 'fog');
  const start = await read();
  expect(start.atmosphere.fog).toBeLessThan(.1);
  await reach(4.05);
  const dense = await read();
  expect(dense.atmosphere.fog).toBeCloseTo(.73);
  expect(dense.atmosphere.clearRadius).toBe(12);
  expect(dense.weather.precipitation).toBe(0);
  expect(dense.rainStreaks).toBe(0);
  expect(dense.physics.colliders).toBe(start.physics.colliders);
  if (process.env.OPENVICE_F089_SHOTS)
    await page.screenshot({path:process.env.OPENVICE_F089_SHOTS + '/Kuestennebel.png'});
  await reach(24.05);
  expect((await read()).atmosphere.fog).toBe(0);
  expect(errors).toEqual([]);
});

test('F089 a single flash precedes a single thunder sound, and pausing freezes the delay', async ({page}) => {
  test.setTimeout(90000);
  const { read, reach, tick, errors } = await setup(page, 'storm');
  await page.keyboard.press('Space'); // Trusted normal audio unlock.
  await reach(3.90);
  const flash = await read();
  expect(flash.weather.precipitation).toBe(1);
  expect(flash.atmosphere.flash).toBeGreaterThan(.06);
  expect(flash.weather.thunderPlayed).toBe(0);
  if (process.env.OPENVICE_F089_SHOTS)
    await page.screenshot({path:process.env.OPENVICE_F089_SHOTS + '/Gewitter-Blitzlicht.png'});
  await page.keyboard.press('Escape');
  const pause = page.getByRole('dialog',{name:'Paused'});
  await expect(pause).toBeVisible();
  await tick(10);
  expect((await read()).weather.outdoorSeconds).toBe(flash.weather.outdoorSeconds);
  await pause.getByRole('button',{name:'Resume'}).click();
  await reach(5.2);
  const heard = await read();
  expect(heard.atmosphere.flash).toBe(0);
  expect(heard.weather.thunderPlayed).toBe(1);
  await reach(6.6);
  expect((await read()).weather.thunderPlayed).toBe(1);
  expect(errors).toEqual([]);
});

test('F089 reduced motion omits the flash while retaining low-tier fog and thunder', async ({page}) => {
  test.setTimeout(85000);
  await page.emulateMedia({reducedMotion:'reduce'});
  const { read, reach, errors } = await setup(page,'storm','low');
  await page.keyboard.press('Space');
  await reach(3.9);
  const storm = await read();
  expect(storm.weather.lightning).toBeGreaterThan(.5);
  expect(storm.atmosphere.flash).toBe(0);
  expect(storm.atmosphere.fog).toBeGreaterThan(.1);
  expect(storm.atmosphere.fog).toBeLessThan(.4);
  expect(storm.rainStreaks).toBeLessThanOrEqual(128);
  await reach(5.2);
  expect((await read()).weather.thunderPlayed).toBe(1);
  expect(errors).toEqual([]);
});
