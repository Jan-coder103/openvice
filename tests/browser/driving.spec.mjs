import { test, expect } from '@playwright/test';

test('F027 drive the first van, protect its origin, and exit safely at the new location', async ({ page }, testInfo) => {
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 720, height: 600 });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    let next = 0, time = 0;
    const pending = new Map();
    window.requestAnimationFrame = callback => { pending.set(++next, callback); return next; };
    window.cancelAnimationFrame = key => pending.delete(key);
    window.feedDrive = (frames, codes) => {
      for (const code of codes) window.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true }));
      for (let i = 0; i < frames; i++) {
        time += 1000 / 30;
        const callbacks = [...pending.values()];
        pending.clear();
        for (const callback of callbacks) callback(time);
      }
      for (const code of codes) window.dispatchEvent(new KeyboardEvent('keyup', { code, bubbles: true }));
    };
  });
  const snap = () => page.locator('#scene-diagnostics').evaluate(out => JSON.parse(out.textContent));
  const advance = (n, ...codes) => page.evaluate(([n,codes]) => window.feedDrive(n,codes), [n,codes]);
  await page.goto('/?inspect=1&start=parking&backend=webgl2&quality=high');
  const status = page.locator('#scene-status');
  await expect(status).toHaveAttribute('data-state', /^(running|failed)$/);
  if (await status.getAttribute('data-state') === 'failed') {
    test.skip(!await page.evaluate(() => Boolean(document.createElement('canvas').getContext('webgl2'))),
      'No usable WebGL 2 graphics context on this host.');
  }
  await expect(status).toHaveAttribute('data-state', 'running');
  await advance(4);
  await advance(2,'KeyE');
  const start = await snap();
  expect(start.interaction.mounted).toBe('parked:6');
  expect(start.driving).toHaveLength(1);
  expect(start.physics.characters).toBe(0);
  expect(start.parkedHullCount).toBe(start.parked.length - 1);
  const startTile = start.world.playerTile.id;
  const van = state => state.driving.find(car => car.id === 'parked:6');
  const x = state => van(state).pose.position.x;
  const speed = state => Math.hypot(van(state).vx, van(state).vz);
  expect(van(start).surface).toBe('asphalt');
  await advance(54, 'KeyW');
  const running = await snap();
  expect(speed(running)).toBeGreaterThan(3);
  expect(van(running).surface).not.toBe(van(start).surface);
  expect(x(running)).toBeGreaterThan(x(start) + 4);
  expect(running.world.playerTile.id).not.toBe(startTile);
  expect(running.streaming.tiles.find(tile => tile.id === startTile)?.protected).toBe(true);
  await advance(2, 'KeyE');
  expect((await snap()).interaction.mounted).toBe('parked:6');

  let stopped = await snap();
  for (let i = 0; i < 50 && speed(stopped) > .75; i++) {
    await advance(1, 'KeyS');
    stopped = await snap();
  }
  expect(speed(stopped)).toBeLessThan(.85);
  await advance(2, 'KeyE');
  const exited = await snap();
  expect(exited.interaction.mounted).toBeNull();
  expect(exited.physics.characters).toBe(1);
  expect(exited.player.groundSurface).not.toBe('water');
  expect(x(exited)).toBeCloseTo(x(stopped), 1);
  expect(x(exited)).toBeGreaterThan(x(start) + 4);
  await advance(2, 'KeyE');
  expect((await snap()).interaction.mounted).toBe('parked:6');
  await page.getByRole('button', { name: 'Stop scene' }).click();
  await expect(status).toHaveAttribute('data-state', 'stopped');
  const cleared = await snap();
  expect(cleared.driving).toEqual([]);
  expect(cleared.physics.colliders).toBe(0);
  expect(errors).toEqual([]);
});
