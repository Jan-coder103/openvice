import { expect, test } from '@playwright/test';

const rainPath = '/raining_background.mp3';

async function setup(page) {
  const errors = [], rainRequests = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => { if (new URL(request.url()).pathname.endsWith(rainPath)) rainRequests.push(request.url()); });
  await page.setViewportSize({width:960,height:680});
  await page.addInitScript(() => {
    window.testAudio = [];
    const NativeAudio = window.Audio;
    window.Audio = class extends NativeAudio {
      constructor(...args) { super(...args); window.testAudio.push(this); }
    };
    let id = 0, time = 0;
    const pending = new Map();
    window.requestAnimationFrame = cb => { pending.set(++id, cb); return id; };
    window.cancelAnimationFrame = key => pending.delete(key);
    window.stepWeather = (count, ms) => {
      for (let i=0; i<count; i++) {
        time += ms;
        const batch = [...pending.values()];
        pending.clear();
        for (const cb of batch) cb(time);
      }
    };
  });
  const read = () => page.locator('#scene-diagnostics').evaluate(out => JSON.parse(out.textContent));
  const advance = (n=1, ms=125) => page.evaluate(([n,ms]) => window.stepWeather(n,ms),[n,ms]);
  const status = page.locator('#scene-status');
  const open = async (preset, where='crossing') => {
    await page.goto(`/?inspect=1&start=${where}&weather=${preset}&backend=webgl2&quality=balanced&tile-prep=sync`);
    await expect(status).toHaveAttribute('data-state', /^(running|failed)$/, {timeout:20000});
    if (await status.getAttribute('data-state') === 'failed')
      test.skip(!await page.evaluate(() => Boolean(document.createElement('canvas').getContext('webgl2'))), 'WebGL 2 unavailable on this host.');
    await expect(status).toHaveAttribute('data-state','running');
    await advance(1,16);
    // Fake frame batches cannot service pending worker/collider callbacks.
    // Yield between tiny ticks until terrain is actually simulation-ready.
    await expect.poll(async () => { await advance(1,16); return (await read()).streaming?.waitingForCollision; })
      .toBe(false);
  };
  return {read,advance,status,open,errors,rainRequests};
}

test('F073 a real shower starts from dry without loading the rain audio early', async ({page}) => {
  test.setTimeout(80000);
  const {read,advance,status,open,errors,rainRequests} = await setup(page);
  await open('cycle');
  await page.keyboard.press('Space');
  expect((await read()).weather.phase).toBe('dry');
  expect((await read()).rainStreaks).toBe(0);
  expect(rainRequests).toHaveLength(0);
  await advance(40);
  expect((await read()).weather.phase).toBe('shower');
  expect((await read()).weather.asphaltWetness).toBeGreaterThan(.1);
  expect((await read()).rainStreaks).toBeGreaterThan(0);
  expect((await read()).rainStreaks).toBeLessThanOrEqual(120);
  await expect.poll(() => page.evaluate(path => window.testAudio.some(v => v.loop &&
    v.src.endsWith(path) && v.currentTime > .05),rainPath)).toBe(true);
  expect(rainRequests.length).toBeGreaterThan(0);
  await page.getByRole('button',{name:'Mute game sounds'}).click();
  expect(await page.evaluate(path => window.testAudio.find(v=>v.src.endsWith(path)).volume,rainPath)).toBe(0);
  await page.locator('#stop-scene').click();
  await expect(status).toHaveAttribute('data-state','stopped');
  expect((await read()).rainStreaks).toBe(0);
  expect(await page.evaluate(() => window.testAudio.every(v=>v.paused && !v.getAttribute('src')))).toBe(true);
  expect(errors).toEqual([]);
});

test('F073 precipitation quits before asphalt dries without changing tile residency', async ({page}) => {
  test.setTimeout(110000);
  const {read,advance,open,errors,rainRequests} = await setup(page);
  await open('ending');
  const raining = await read();
  expect(raining.weather.phase).toBe('shower');
  expect(raining.weather.asphaltWetness).toBe(1);
  await advance(32);
  const drying = await read();
  expect(drying.weather.phase).toBe('drying');
  expect(drying.weather.asphaltWetness).toBeLessThan(1);
  expect(drying.weather.asphaltWetness).toBeGreaterThan(.8);
  expect(drying.rainStreaks).toBe(0);
  expect(rainRequests).toHaveLength(0); // No trusted audio gesture in this scene.
  expect(drying.world.playerTile.id).toBe(raining.world.playerTile.id);
  if (process.env.OPENVICE_WEATHER_SHOTS) {
    for (const preset of ['dry','rain','drying']) {
      await open(preset);
      await page.locator('#developer-menu').evaluate(menu=>{menu.open=false;});
      await advance(6);
      await page.screenshot({path:process.env.OPENVICE_WEATHER_SHOTS+'/'+preset+'.png'});
    }
  }
  expect(errors).toEqual([]);
});

test('F073 outdoor rain pauses in a real building and resumes at its exit', async ({page}) => {
  test.setTimeout(85000);
  await page.emulateMedia({reducedMotion:'reduce'});
  const {read,advance,open,status,errors} = await setup(page);
  await open('rain','door-marina');
  const first = await read();
  expect(first.rainStreaks).toBeGreaterThan(0);
  // Advance outdoor weather time well past any fresh-clock reading,
  // so a reset on exterior restart cannot pass the return assert.
  for (let i=0; i<12 && (await read()).weather.outdoorSeconds < 3; i++)
    await advance(8);
  const preEntry = await read();
  expect(preEntry.weather.outdoorSeconds).toBeGreaterThanOrEqual(3);
  expect(preEntry.rainStreaks).toBeGreaterThan(0);
  await page.keyboard.press('e');
  await advance(2);
  await expect(page.locator('.interior-location')).toHaveText('Marina office',{timeout:15000});
  expect((await read()).rainStreaks).toBe(0);
  await advance(30);
  await page.keyboard.press('e');
  await advance(2);
  await expect(page.locator('.interior-location')).toHaveCount(0,{timeout:15000});
  await expect(status).toHaveAttribute('data-state','running');
  await advance(5);
  const returned = await read();
  expect(returned.rainStreaks).toBeGreaterThan(0);
  // Resumed, not reset, and paused while inside despite the 30 frames.
  expect(returned.weather.outdoorSeconds)
    .toBeGreaterThanOrEqual(preEntry.weather.outdoorSeconds);
  expect(returned.weather.outdoorSeconds)
    .toBeLessThan(preEntry.weather.outdoorSeconds + 1.5);
  expect(returned.world.playerTile.id).toBe(first.world.playerTile.id);
  expect(errors).toEqual([]);
});

test('F073 the boulevard keeps local rainwater after rain, then fades it without new draws', async ({page}) => {
  test.setTimeout(150000);
  const {read,advance,open,errors} = await setup(page);
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open('ending');
  const heldAt = async (target) => {
    let current = await read();
    for (let i=0; i<10 && current.weather.outdoorSeconds < target; i++) {
      await advance(Math.min(60, Math.ceil((target - current.weather.outdoorSeconds) / .125)));
      current = await read();
    }
    expect(current.weather.outdoorSeconds).toBeGreaterThanOrEqual(target);
    return current;
  };
  const full = await heldAt(30.2);
  expect(full.weather.precipitation).toBe(0);
  expect(full.weather.asphaltWetness).toBe(0);
  expect(full.rainPuddles.opacity).toBe(1);
  expect(full.rainPuddles.radius).toBe(31);
  const fade = await heldAt(32.45);
  expect(fade.rainPuddles.opacity).toBeGreaterThan(.30);
  expect(fade.rainPuddles.opacity).toBeLessThan(.65);
  expect(fade.rainPuddles.seed).toBe(full.rainPuddles.seed);
  const dry = await heldAt(34.15);
  expect(dry.rainPuddles.opacity).toBe(0);
  expect(dry.drawCalls).toBe(full.drawCalls);
  expect(dry.triangles).toBe(full.triangles);
  expect(errors).toEqual([]);
});
