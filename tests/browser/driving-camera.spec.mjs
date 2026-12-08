import { test, expect } from '@playwright/test';

test('F029 driving camera and map share heading, restore walking and reset on restart', async ({ page }, testInfo) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 720, height: 600 });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    let next = 0, time = 0;
    const pending = new Map();
    window.requestAnimationFrame = callback => { pending.set(++next, callback); return next; };
    window.cancelAnimationFrame = key => pending.delete(key);
    window.feedCamera = (frames, cadence, codes) => {
      for (const code of codes) window.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true }));
      for (let i = 0; i < frames; i++) {
        time += 1000 / cadence;
        const callbacks = [...pending.values()];
        pending.clear();
        for (const callback of callbacks) callback(time);
      }
      for (const code of codes) window.dispatchEvent(new KeyboardEvent('keyup', { code, bubbles: true }));
    };
  });
  const snap = () => page.locator('#scene-diagnostics').evaluate(out => JSON.parse(out.textContent));
  const map = page.locator('.game-minimap');
  const trajectories = [];
  for (const cadence of [30, 60]) {
    await page.goto('/?inspect=1&start=parking&backend=webgl2&quality=high');
    const status = page.locator('#scene-status');
    await expect(status).toHaveAttribute('data-state', /^(running|failed)$/);
    if (await status.getAttribute('data-state') === 'failed') {
      test.skip(!await page.evaluate(() => Boolean(document.createElement('canvas').getContext('webgl2'))),
        'No usable WebGL 2 graphics context on this host.');
    }
    await expect(status).toHaveAttribute('data-state', 'running');
    let rate = cadence;
    const advance = (n, ...codes) => page.evaluate(([n,rate,codes]) => window.feedCamera(n,rate,codes), [n,rate,codes]);
    const shared = async () => {
      const state = await snap();
      expect(Number(await map.getAttribute('data-yaw'))).toBeCloseTo(state.camera.yaw, 12);
      expect(state.camera.target).toEqual(state.player.renderedPose.position);
      expect(state.groundDirections).toEqual({ right: { x: 1, z: 0 }, up: { x: 0, z: -1 } });
      expect(state.streaming.peakResident).toBeLessThanOrEqual(64);
      expect(state.streaming.tiles.filter(tile => tile.protected).every(tile => tile.state === 'active')).toBe(true);
      return state;
    };
    await advance(1);
    const initial = await shared();
    expect(initial.camera.yaw).toBe(0);
    await advance(cadence / 10, 'KeyE');
    const entering = await shared();
    expect(entering.interaction.mounted).toBe('parked:6');
    expect(Math.abs(entering.camera.yaw)).toBeGreaterThan(.1);
    expect(Math.abs(entering.camera.yaw)).toBeLessThan(1.5);
    await expect(map).toHaveAttribute('data-mode', 'driving');
    await advance(cadence * 2);
    const settled = await shared();
    const car = settled.driving[0].pose.rotation;
    const targetYaw = 2 * Math.atan2(car.y, car.w) + Math.PI;
    expect(Math.cos(settled.camera.yaw - targetYaw)).toBeCloseTo(1, 7);
    await advance(cadence, 'KeyW');
    const moving = await shared();
    await advance(cadence, 'KeyW', 'KeyD');
    const turned = await shared();
    expect(Math.abs(turned.camera.yaw - moving.camera.yaw)).toBeGreaterThan(.05);
    expect(turned.world.playerTile.id).not.toBe(initial.world.playerTile.id);
    trajectories.push([entering, settled, moving, turned].map(s => ({ camera: s.camera, pose: s.player.renderedPose })));
    if (cadence === 30) await page.screenshot({ path: testInfo.outputPath('driving-heading.png') });
    rate = 15; // Keep four fixed steps per draw for the remaining lifecycle checks.
    await advance(rate * 2);
    let stopped = await snap();
    const speed = state => Math.hypot(state.driving[0].vx, state.driving[0].vz);
    for (let i = 0; i < rate * 10 && speed(stopped) > .7; i++) {
      await advance(1, 'KeyS');
      stopped = await snap();
    }
    expect(speed(stopped)).toBeLessThan(.85);
    await advance(2, 'KeyE');
    expect((await snap()).interaction.mounted).toBeNull();
    await expect(map).toHaveAttribute('data-mode', 'walking');
    await advance(rate * 4);
    const exited = await shared();
    expect(exited.camera.yaw).toBe(0);
    await advance(rate, 'KeyD'); // Clear the exited car before testing northward walking.
    const clear = await shared();
    await advance(rate / 2, 'KeyW');
    const walked = await shared();
    expect(walked.player.pose.position.z).toBeLessThan(clear.player.pose.position.z - 1);
    await page.locator('#stop-scene').click();
    await expect(status).toHaveAttribute('data-state', 'stopped');
    await expect(map).toHaveCount(0);
    expect((await snap()).physics.colliders).toBe(0);
    await page.locator('#start-scene').click();
    await expect(status).toHaveAttribute('data-state', 'running');
    await advance(1);
    expect((await shared()).camera.yaw).toBe(0);
  }
  // Equal fixed-step histories produce equal poses and presentation at matching times.
  const compare = (a, b) => {
    if (typeof a === 'number') expect(a).toBeCloseTo(b, 8);
    else for (const key of Object.keys(a)) compare(a[key], b[key]);
  };
  compare(trajectories[0], trajectories[1]);
  expect(errors).toEqual([]);
});
