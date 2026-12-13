import { expect, test } from '@playwright/test';

async function open(page, site) {
  await page.setViewportSize({ width: 800, height: 560 });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => {
    let n = 0, t = 0;
    const queue = new Map();
    window.requestAnimationFrame = cb => { queue.set(++n, cb); return n; };
    window.cancelAnimationFrame = id => queue.delete(id);
    window.streetFrames = (count, keys) => {
      for (const code of keys) window.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true }));
      for (let i = 0; i < count; i++) {
        const batch = [...queue.values()]; queue.clear(); t += 125;
        for (const cb of batch) cb(t);
      }
      for (const code of keys) window.dispatchEvent(new KeyboardEvent('keyup', { code, bubbles: true }));
    };
  });
  const status = page.locator('#scene-status');
  const advance = (n, keys = []) => page.evaluate(([n, keys]) => window.streetFrames(n, keys), [n, keys]);
  const read = () => page.locator('#scene-diagnostics').evaluate(out => JSON.parse(out.textContent));
  await page.goto('/?inspect=1&start=' + site + '&backend=webgl2&quality=low');
  await expect(status).toHaveAttribute('data-state', /^(running|failed)$/, { timeout: 20000 });
  if (await status.getAttribute('data-state') === 'failed') {
    test.skip(!await page.evaluate(() => Boolean(document.createElement('canvas').getContext('webgl2'))), 'No WebGL 2.');
  }
  await expect(status).toHaveAttribute('data-state', 'running');
  await page.locator('#developer-menu').evaluate(menu => { menu.open = false; });
  async function until(predicate, key, attempts = 64, burst = 3) {
    let state;
    for (let i = 0; i < attempts; i++) {
      await advance(burst, key ? [key] : []);
      state = await read();
      if (predicate(state)) return state;
    }
    throw Error('Encounter condition not reached: ' + JSON.stringify({
      point: state.player.pose.position, site: state.neighborhood, patio: state.cafeShelter, weather: state.weather,
    }));
  }
  async function stop() {
    await page.locator('#stop-scene').evaluate(button => button.click());
    await expect(status).toHaveAttribute('data-state', 'stopped');
    const end = await read();
    expect(end.physics.bodies).toBe(0);
    expect(end.gpuBytes).toBe(0);
    expect(errors).toEqual([]);
  }
  return { advance, read, until, stop, hint: page.locator('#vehicle-hint') };
}

test('F070 picks up and returns the last orange on the real supermarket approach', async ({ page }) => {
  const { advance, read, until, stop, hint } = await open(page, 'oranges');
  const first = await until(s => s.neighborhood.active?.id === 'oranges', undefined, 26);
  expect(first.neighborhood.seen).toBe(false);
  await until(s => s.player.pose.position.z < -113.45, 'KeyW', 110, 2);
  await until(s => s.neighborhood.oranges?.phase === 'waiting', undefined, 45, 2);
  await expect(hint).toHaveText('E · Pick up orange');
  await advance(1, ['KeyE']);
  expect((await read()).neighborhood.oranges?.phase).toBe('carried');
  // Return toward the shopper; help never pays or adds persistent state.
  await until(s => Math.abs(s.player.pose.position.z - -113.15) < .3, 'KeyS', 12, 1);
  await expect(hint).toHaveText('E · Return orange');
  await advance(1, ['KeyE']);
  const done = await read();
  expect(done.neighborhood.oranges?.phase).toBe('returned');
  expect(done.neighborhood.oranges.fruits.some(orange => orange.shown)).toBe(false);
  await expect(hint).toHaveText('Thanks for helping!');
  await stop();
});

test('F070 catches a fish with a spectator on the actual harbour pier', async ({ page }) => {
  const { until, stop } = await open(page, 'angler');
  const first = await until(s => s.neighborhood.active?.id === 'angler', undefined, 26);
  expect(first.neighborhood.seen).toBe(false);
  await until(s => s.player.pose.position.z < -212.5, 'KeyW', 95, 2);
  await until(s => s.player.pose.position.x > 312.65, 'KeyD', 24, 2);
  const showing = await until(s => s.neighborhood.fishing?.fish.shown, undefined, 35, 2);
  expect(showing.neighborhood.active.id).toBe('angler');
  expect(showing.neighborhood.fishing.watcher.x).toBeGreaterThan(309.1);
  const caught = await until(s => s.neighborhood.fishing?.fish.y > 1, undefined, 24, 1);
  expect(caught.neighborhood.fishing.fish.z).toBeGreaterThan(-239.60);
  await stop();
});

test('F070 café patrons run under the roof during a real shower and return to their chairs', async ({ page }) => {
  const { read, until, stop } = await open(page, 'cafe-shelter');
  const dry = await until(s => s.cafeShelter?.phase === 'seated', undefined, 10, 1);
  expect(dry.cafeShelter.poses.every(p => p.shopPose === 'sit')).toBe(true);
  const run = await until(s => s.cafeShelter?.phase === 'running-in', undefined, 34, 1);
  expect(run.weather.phase).toBe('shower');
  expect(run.cafeShelter.poses.map(p => p.motion)).toEqual(['run','run']);
  const under = await until(s => s.cafeShelter?.phase === 'sheltered', undefined, 25, 1);
  expect(under.cafeShelter.poses.every(p => p.z > -168)).toBe(true);
  const walk = await until(s => s.cafeShelter?.phase === 'walking-out', undefined, 55, 4);
  expect(walk.weather.phase).toBe('drying');
  expect(walk.cafeShelter.poses.every(p => p.motion === 'walk')).toBe(true);
  await until(s => s.cafeShelter.phase === 'seated', undefined, 10, 4);
  expect((await read()).cafeShelter.poses.map(p => ({x:p.x,z:p.z})))
    .toEqual(dry.cafeShelter.poses.map(p => ({x:p.x,z:p.z})));
  await stop();
});
