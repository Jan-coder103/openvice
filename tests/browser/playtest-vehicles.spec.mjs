import { test, expect } from '@playwright/test';

async function setup(page, start) {
  await page.setViewportSize({ width: 720, height: 600 });
  await page.addInitScript(() => {
    let time = 0, index = 0;
    const queued = new Map();
    window.requestAnimationFrame = callback => { queued.set(++index, callback); return index; };
    window.cancelAnimationFrame = id => queued.delete(id);
    window.advanceTestFrames = (count, codes) => {
      for (const code of codes) window.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true }));
      for (let frame = 0; frame < count; frame++) {
        time += 1000 / 15;
        const callbacks = [...queued.values()];
        queued.clear();
        for (const callback of callbacks) callback(time);
      }
      for (const code of codes) window.dispatchEvent(new KeyboardEvent('keyup', { code, bubbles: true }));
    };
  });
  const load = async () => {
    await page.goto(`/?inspect=1&start=${start}&backend=webgl2`);
    const status = page.locator('#scene-status');
    await expect(status).toHaveAttribute('data-state', /^(running|failed)$/);
    if (await status.getAttribute('data-state') === 'failed') {
      test.skip(!await page.evaluate(() => Boolean(document.createElement('canvas').getContext('webgl2'))),
        'No usable WebGL 2 context.');
    }
    await expect(status).toHaveAttribute('data-state', 'running');
  };
  const advance = (n, ...keys) => page.evaluate(([n, keys]) => window.advanceTestFrames(n, keys), [n, keys]);
  const read = () => page.locator('#scene-diagnostics').evaluate(out => JSON.parse(out.textContent));
  const outlines = async () => {
    await page.keyboard.press('F3');
    await page.getByLabel('Actor hitboxes').check();
  };
  return { load, advance, read, outlines };
}

for (const start of ['parking', 'boat']) test(`A/D turn left/right in the ${start === 'boat' ? 'boat' : 'car'}`, async ({ page }) => {
  const { load, advance, read, outlines } = await setup(page, start);
  const id = start === 'boat' ? 'boat:marina' : 'parked:6';
  for (const [key, sign] of [['KeyA', 1], ['KeyD', -1]]) {
    await load();
    await advance(6);
    await outlines();
    await advance(2);
    expect((await read()).vehicleHitboxes[id]).toBe(start === 'boat' ? 'box' : 'mesh');
    await advance(2, 'KeyE');
    const before = await read();
    expect(before.interaction.mounted).toBe(id);
    expect(before.vehicleHitboxes[id]).toBe('box');
    const pose = state => start === 'boat' ? state.boating.pose : state.driving.find(car => car.id === id).pose;
    const yaw = state => 2 * Math.atan2(pose(state).rotation.y, pose(state).rotation.w);
    await advance(24, 'KeyW', key);
    const delta = yaw(await read()) - yaw(before);
    expect(sign * Math.atan2(Math.sin(delta), Math.cos(delta))).toBeGreaterThan(.1);
    await page.keyboard.press('F3');
    await advance(1);
    expect((await read()).vehicleHitboxes).toEqual({});
  }
});

test('F3 outlines live traffic and releases its outlines', async ({ page }, testInfo) => {
  const { load, advance, read, outlines } = await setup(page, 'traffic');
  await load();
  await outlines();
  await expect.poll(async () => {
    await advance(12);
    const state = await read();
    return state.traffic.live.length > 0
      && state.traffic.live.every(car => state.vehicleHitboxes[car.id] === 'box');
  }, { timeout: 15_000 }).toBe(true);
  await page.locator('#world-view').screenshot({ path: testInfo.outputPath('vehicle-hitboxes.png') });
  await page.locator('#stop-scene').click();
  await expect(page.locator('#scene-status')).toHaveAttribute('data-state', 'stopped');
  expect((await read()).vehicleHitboxes).toEqual({});
});
