import { expect, test } from '@playwright/test';

test('F070 warns beside the live boulevard, keeps its collision and clears outside the camera', async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 560 });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    let n = 0, t = 0, seed = 12;
    Math.random = () => (seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296;
    const queue = new Map();
    window.requestAnimationFrame = callback => { queue.set(++n, callback); return n; };
    window.cancelAnimationFrame = id => queue.delete(id);
    window.testBreakdown = (count, keys) => {
      for (const code of keys) window.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true }));
      for (let i = 0; i < count; i++) {
        const batch = [...queue.values()]; queue.clear(); t += 125;
        for (const callback of batch) callback(t);
      }
      for (const code of keys) window.dispatchEvent(new KeyboardEvent('keyup', { code, bubbles: true }));
    };
  });
  const status = page.locator('#scene-status');
  const advance = (n, keys = []) => page.evaluate(([n, keys]) => window.testBreakdown(n, keys), [n, keys]);
  const read = () => page.locator('#scene-diagnostics').evaluate(out => JSON.parse(out.textContent));
  await page.goto('/?inspect=1&start=breakdown&backend=webgl2&quality=low');
  await expect(status).toHaveAttribute('data-state', /^(running|failed)$/, { timeout: 20000 });
  if (await status.getAttribute('data-state') === 'failed') {
    test.skip(!await page.evaluate(() => Boolean(document.createElement('canvas').getContext('webgl2'))), 'No WebGL 2.');
  }
  await expect(status).toHaveAttribute('data-state', 'running');
  await page.locator('#developer-menu').evaluate(menu => { menu.open = false; });
  let state;
  for (let i = 0; i < 15; i++) {
    await advance(4);
    state = await read();
    if (state.breakdown.active) break;
  }
  expect(state.breakdown.active?.id).toBe('central-east');
  expect(state.breakdown.seen).toBe(false);
  expect(state.breakdown.spawned).toBe(1);
  const lights = new Set([state.breakdown.hazardsOn]);
  for (let i = 0; i < 5; i++) { await advance(2); lights.add((await read()).breakdown.hazardsOn); }
  expect(lights).toEqual(new Set([true, false]));
  // Approach in the live island. The already-installed event becomes visible, not a new spawn.
  for (let i = 0; i < 24; i++) {
    await advance(4, ['ShiftLeft', 'KeyD']);
    state = await read();
    if (state.player.pose.position.x >= 61) break;
  }
  expect(state.player.pose.position.x).toBeGreaterThan(60);
  expect(state.breakdown.seen).toBe(true);
  expect(state.breakdown.spawned).toBe(1);
  await expect.poll(async () => { await advance(2); return (await read()).scenery.placed; })
    .toContain('breakdown:central-east');
  const traffic = new Map();
  let passed = false;
  for (let i = 0; i < 20; i++) {
    await advance(4, i < 5 ? ['ShiftLeft', 'KeyD'] : []);
    state = await read();
    for (const car of state.traffic.live) {
      if (Math.abs(car.pose.position.x - state.breakdown.active.position.x) > 27) continue;
      const first = traffic.get(car.id);
      if (first === undefined) traffic.set(car.id, car.navigation?.travelled??car.progress);
      else if ((car.navigation?.travelled??car.progress) - first > 8) passed = true;
    }
  }
  expect(passed).toBe(true);
  // A fixed hull blocks walking, without creating an enterable/driveable parked vehicle.
  expect(state.player.pose.position.x).toBeGreaterThan(69);
  expect(state.player.pose.position.x).toBeLessThan(73);
  expect(state.parked.some(car => car.id === 'breakdown:central-east')).toBe(false);
  expect(state.breakdown.active.id).toBe('central-east');
  if (process.env.OPENVICE_BREAKDOWN_SCREENSHOT)
    await page.getByLabel('Main world view').screenshot({ path: process.env.OPENVICE_BREAKDOWN_SCREENSHOT });

  for (let i = 0; i < 30; i++) {
    await advance(4, ['ShiftLeft', 'KeyA']);
    state = await read();
    if (state.breakdown.released === 1) break;
  }
  expect(state.breakdown.active).toBeNull();
  expect(state.breakdown.released).toBe(1);
  expect(state.scenery.placed).not.toContain('breakdown:central-east');
  expect(state.breakdown.spawned).toBe(1);
  // Return during the cooldown; the old hull must no longer stop the player.
  for (let i = 0; i < 32; i++) {
    await advance(4, ['ShiftLeft', 'KeyD']);
    state = await read();
    if (state.player.pose.position.x > 79) break;
  }
  expect(state.player.pose.position.x).toBeGreaterThan(79);
  expect(state.breakdown.active).toBeNull();
  expect(state.breakdown.spawned).toBe(1);
  await page.locator('#stop-scene').evaluate(button => button.click());
  await expect(status).toHaveAttribute('data-state', 'stopped');
  state = await read();
  expect(state.physics.bodies).toBe(0);
  expect(state.physics.colliders).toBe(0);
  expect(state.gpuBytes).toBe(0);
  expect(errors).toEqual([]);
});
