import { test, expect } from '@playwright/test';

test('F025 parked cars load locally, block walking, release on travel and restore on reload', async ({ page }, testInfo) => {
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 900, height: 680 });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    let next = 0, time = 0;
    const pending = new Map();
    window.requestAnimationFrame = callback => { pending.set(++next, callback); return next; };
    window.cancelAnimationFrame = key => pending.delete(key);
    window.walkFrames = (code, frames, dt = 1000 / 15) => {
      if (code) window.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true }));
      for (let frame = 0; frame < frames; frame++) {
        const callbacks = [...pending.values()];
        pending.clear();
        time += dt;
        for (const callback of callbacks) callback(time);
      }
      if (code) window.dispatchEvent(new KeyboardEvent('keyup', { code, bubbles: true }));
    };
  });
  const target = '/?inspect=1&start=parking&backend=webgl2&quality=high';
  const status = page.locator('#scene-status');
  const snapshot = () => page.locator('#scene-diagnostics').evaluate(out => JSON.parse(out.textContent));
  const advance = (code, frames, dt) => page.evaluate(([code, frames, dt]) => window.walkFrames(code, frames, dt), [code, frames, dt]);
  const visit = async () => {
    await page.goto(target);
    await expect(status).toHaveAttribute('data-state', /^(running|failed)$/);
    if (await status.getAttribute('data-state') === 'failed') {
      test.skip(!await page.evaluate(() => Boolean(document.createElement('canvas').getContext('webgl2'))),
        'No WebGL 2 graphics context on this host.');
    }
    await expect(status).toHaveAttribute('data-state', 'running');
  };
  await visit();
  await expect.poll(async () => {
    await advance(null,1,16);
    return (await snapshot()).scenery.placed;
  }).toEqual(expect.arrayContaining(['parked:6','parked:7']));
  const first = await snapshot();
  const parked = first.parked.find(car => car.id === 'parked:6');
  expect(parked.occupants).toEqual({});
  expect(first.parked.length).toBeLessThan(9);
  expect(first.player.groundSurface).toBe('concrete');
  await advance('KeyS', 24);
  const contact = await snapshot();
  expect(contact.player.pose.position.z - first.player.pose.position.z).toBeGreaterThan(.35);
  expect(contact.player.pose.position.z).toBeLessThan(parked.pose.position[2] - .8);
  await advance('KeyS', 12);
  expect((await snapshot()).player.pose.position.z).toBeCloseTo(contact.player.pose.position.z, 1);
  await advance('KeyA', 240, 8000/60);
  const away = await snapshot();
  expect(away.player.pose.position.x).toBeLessThan(parked.pose.position[0] - 40);
  expect(away.parked.map(v => v.id)).not.toContain('parked:6');
  expect(away.terrainTiles).toBeLessThanOrEqual(64);

  await page.route('**/boxy-delivery-van-a3ceae.glb', route => route.fulfill({ status: 404 }));
  await visit();
  await expect.poll(async () => {
    await advance(null,1,16);
    return (await snapshot()).scenery.models['boxy-delivery-van-a3ceae'];
  }).toBe('unavailable');
  const fallback = await snapshot();
  expect(fallback.parked.find(v => v.id === 'parked:6')).toEqual(parked);
  expect(fallback.scenery.placed).not.toContain('parked:6');
  expect(fallback.scenery.fallbackPieces).toBeGreaterThan(0);
  await page.getByRole('button', { name: 'Stop scene' }).click();
  await expect(status).toHaveAttribute('data-state', 'stopped');
  expect((await snapshot()).parked).toEqual([]);
  expect((await snapshot()).gpuBytes).toBe(0);
  expect(errors).toEqual([]);
});
