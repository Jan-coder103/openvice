import { test, expect } from '@playwright/test';

for (const missingModel of [false, true]) test(`F026/F048 safe car transfer choreographs the avatar${missingModel ? ' with missing player art' : ''}`, async ({ page }) => {
  if (missingModel) await page.route('**/suburban-resident-a9db9c.glb', route => route.abort());
  await page.setViewportSize({width: 860, height: 640});
  const errors = [];
  page.on('pageerror', err => errors.push(err.message));
  await page.addInitScript(() => {
    let time = 0, next = 0;
    const pending = new Map();
    window.requestAnimationFrame = callback => { pending.set(++next, callback); return next; };
    window.cancelAnimationFrame = key => pending.delete(key);
    window.entryFrames = (n, key, repeat = false, release = true) => {
      if (key) window.dispatchEvent(new KeyboardEvent('keydown', { code: key, bubbles: true, repeat }));
      for (let i=0; i<n; i++) {
        const callbacks = [...pending.values()];
        pending.clear();
        time += 1000 / 30;
        for (const callback of callbacks) callback(time);
      }
      if (key && release) window.dispatchEvent(new KeyboardEvent('keyup', { code: key, bubbles: true }));
    };
  });
  const scene = page.locator('#scene-status');
  const read = () => page.locator('#scene-diagnostics').evaluate(out => JSON.parse(out.textContent));
  // Explicit array destructuring keeps all frame control inside the page context.
  const advance = (n, key = null, repeat = false, release = true) =>
    page.evaluate(args => window.entryFrames(...args), [n, key, repeat, release]);
  await page.goto('/?inspect=1&start=parking&backend=webgl2&quality=balanced');
  await expect(scene).toHaveAttribute('data-state', /^(running|failed)$/);
  if (await scene.getAttribute('data-state') === 'failed') {
    test.skip(!await page.evaluate(() => Boolean(document.createElement('canvas').getContext('webgl2'))),
      'No WebGL 2 graphics context on this host.');
  }
  await expect(scene).toHaveAttribute('data-state', 'running');
  await advance(4);
  await expect(page.locator('#vehicle-hint')).toContainText('Enter vehicle');
  await expect.poll(async () => { await advance(1); return (await read()).playerArt.state; }).toBe(missingModel ? 'unavailable' : 'ready');
  const before = await read();
  expect(before.driving).toEqual([]);
  expect(before.parkedHullCount).toBe(before.parked.length);
  await advance(4, 'KeyE', false, false);
  const mounted = await read();
  expect(mounted.interaction.mounted).toBe('parked:6');
  expect(mounted.parked.find(v => v.id === 'parked:6').occupants).toEqual({ driver: 'player' });
  expect(mounted.physics.characters).toBe(0);
  expect(mounted.playerArt).toMatchObject({ visible: true, transfer: { phase: 'enter' } });
  expect(mounted.playerArt.transfer.progress).toBeGreaterThan(0);
  expect(mounted.playerArt.transfer.progress).toBeLessThan(1);
  expect(Math.hypot(mounted.playerArt.transfer.x-mounted.player.pose.position.x,
    mounted.playerArt.transfer.z-mounted.player.pose.position.z)).toBeGreaterThan(.1);
  await advance(3);
  const later = await read();
  expect(later.playerArt.transfer.progress).toBeGreaterThan(mounted.playerArt.transfer.progress);
  if (process.env.OPENVICE_CAPTURE && !missingModel) {
    await page.locator('#developer-menu').evaluate(menu => { menu.open = false; });
    await page.screenshot({path:'/tmp/OpenVice-F048-Einstieg.png'});
    await page.locator('#developer-menu').evaluate(menu => { menu.open = true; });
  }
  // F029 rotates the view on entry, legitimately changing terrain residency.
  // Check chassis ownership rather than comparing whole-world collider totals.
  expect(mounted.driving.map(car => car.id)).toEqual(['parked:6']);
  expect(mounted.parkedHullCount + mounted.driving.length).toBe(mounted.parked.length);
  expect(mounted.physics.bodies).toBe(mounted.physics.colliders);
  await advance(3, 'KeyE', true);
  await advance(12);
  const settled = await read();
  expect(settled.playerArt).toMatchObject({ visible: false, transfer: null });
  const still = settled.player.pose.position;
  expect(still.x).toBeCloseTo(mounted.player.pose.position.x, 4);
  expect(still.z).toBeCloseTo(mounted.player.pose.position.z, 4);
  await expect(page.locator('#vehicle-hint')).toContainText('Exit vehicle');
  await advance(5, 'KeyE');
  const exited = await read();
  expect(exited.interaction.mounted).toBeNull();
  expect(exited.playerArt).toMatchObject({ visible: true, transfer: { phase: 'exit' } });
  expect(exited.physics.characters).toBe(1);
  expect(exited.player.groundSurface).not.toBe('water');
  expect(exited.parked.find(v => v.id === 'parked:6').occupants).toEqual({});
  await advance(6, 'KeyE');
  expect((await read()).interaction.mounted).toBe('parked:6');
  await page.getByRole('button', { name: 'Stop scene' }).click();
  await expect(scene).toHaveAttribute('data-state', 'stopped');
  expect((await read()).physics.colliders).toBe(0);
  expect((await read()).parked).toEqual([]);
  expect((await read()).playerArt.transfer).toBeNull();
  expect(errors).toEqual([]);
});
