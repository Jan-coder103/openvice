import { selectGraphicsQuality } from './quality-settings.mjs';
import { test, expect } from '@playwright/test';

test('F030 real island crashes show damage and smoke, preserve health across seats, and clean up', async ({ page }, testInfo) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 640, height: 480 });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => {
    let time = 0, id = 0;
    const pending = new Map();
    window.requestAnimationFrame = cb => { pending.set(++id, cb); return id; };
    window.cancelAnimationFrame = id => pending.delete(id);
    window.damageFrames = (n, codes) => {
      for (const code of codes) window.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true }));
      for (let i = 0; i < n; i++) {
        time += 1000 / 7.5; // Eight real physics steps per draw; no extra world or damage injection.
        const callbacks = [...pending.values()]; pending.clear();
        for (const cb of callbacks) cb(time);
      }
      for (const code of codes) window.dispatchEvent(new KeyboardEvent('keyup', { code, bubbles: true }));
    };
  });
  const read = () => page.locator('#scene-diagnostics').evaluate(el => JSON.parse(el.textContent));
  const advance = (n, ...codes) => page.evaluate(([n,codes]) => window.damageFrames(n,codes), [n,codes]);
  // This real road route permits enough acceleration for a smoking impact.
  // The former parked:8 route now contacts scenery at low speed instead.
  const car = s => s.parked.find(c => c.id === 'parked:1');
  const speed = s => Math.hypot(s.driving[0].vx, s.driving[0].vz);
  await page.goto('/?inspect=1&start=parking&car=parked:1&backend=webgl2&quality=high');
  const status = page.locator('#scene-status');
  await expect(status).toHaveAttribute('data-state', /^(running|failed)$/);
  if (await status.getAttribute('data-state') === 'failed') {
    test.skip(!await page.evaluate(() => Boolean(document.createElement('canvas').getContext('webgl2'))),
      'No usable WebGL 2 graphics context on this host.');
  }
  await expect(status).toHaveAttribute('data-state', 'running');
  await advance(2);
  expect(car(await read()).damage.integrity).toBe(1);
  await advance(2, 'KeyE');
  expect((await read()).interaction.mounted).toBe('parked:1');
  let state = await read();
  for (let i = 0; i < 50 && !car(state).damage.smoking; i++) {
    await advance(8, 'KeyW');
    state = await read();
  }
  expect(car(state).damage.smoking).toBe(true);
  expect(car(state).damage.accelerationScale).toBeLessThan(1);
  expect(state.vehicleDamage.worn).toContain('parked:1');
  expect(state.vehicleDamage.smoking).toContain('parked:1');
  expect(state.vehicleDamage.instances).toBeLessThanOrEqual(state.parked.length * 9);
  await page.screenshot({ path: testInfo.outputPath('crash-smoke.png') });
  await selectGraphicsQuality(page, 'low');
  await advance(2);
  expect((await read()).vehicleDamage.smoking).toContain('parked:1');
  state = await read();
  for (let i = 0; i < 100 && speed(state) > .6; i++) {
    await advance(1, 'KeyS'); state = await read();
  }
  expect(speed(state)).toBeLessThan(.85);
  const health = car(state).damage;
  await advance(2, 'KeyE');
  state = await read();
  expect(state.interaction.mounted).toBeNull();
  expect(state.player.groundSurface).not.toBe('water');
  expect(car(state).damage).toEqual(health);
  await advance(2, 'KeyE');
  expect((await read()).interaction.mounted).toBe('parked:1');
  expect(car(await read()).damage).toEqual(health);
  await page.locator('#stop-scene').click();
  await expect(status).toHaveAttribute('data-state', 'stopped');
  const stopped = await read();
  expect(stopped.vehicleDamage).toEqual({ worn: [], smoking: [], instances: 0 });
  expect(stopped.physics.colliders).toBe(0);
  expect(stopped.gpuBytes).toBe(0);
  await page.locator('#start-scene').click();
  await expect(status).toHaveAttribute('data-state', 'running');
  await advance(2);
  expect(car(await read()).damage.integrity).toBe(1);
  expect((await read()).vehicleDamage.instances).toBe(0);
  expect(errors).toEqual([]);
});

test('F030 a crash also damages the contacted empty parked car', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 480 });
  await page.addInitScript(() => {
    let time = 0, id = 0;
    const callbacks = new Map();
    window.requestAnimationFrame = cb => { callbacks.set(++id, cb); return id; };
    window.cancelAnimationFrame = id => callbacks.delete(id);
    window.hitParkedCar = codes => {
      for (const code of codes) window.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true }));
      for (let frame = 0; frame < 5; frame++) {
        time += 1000 / 15;
        const batch = [...callbacks.values()]; callbacks.clear();
        for (const cb of batch) cb(time);
      }
      for (const code of codes) window.dispatchEvent(new KeyboardEvent('keyup', { code, bubbles: true }));
    };
  });
  await page.goto('/?inspect=1&start=parking&backend=webgl2&quality=high');
  const status = page.locator('#scene-status');
  await expect(status).toHaveAttribute('data-state', /^(running|failed)$/);
  if (await status.getAttribute('data-state') === 'failed') {
    test.skip(!await page.evaluate(() => Boolean(document.createElement('canvas').getContext('webgl2'))),
      'No usable WebGL 2 graphics context on this host.');
  }
  await expect(status).toHaveAttribute('data-state', 'running');
  const read = () => page.locator('#scene-diagnostics').evaluate(el => JSON.parse(el.textContent));
  await page.evaluate(() => window.hitParkedCar(['KeyE']));
  // The bays are staggered; steer driver-left to align with the next car's lane.
  await page.evaluate(() => window.hitParkedCar(['KeyW', 'KeyA']));
  await page.evaluate(() => window.hitParkedCar(['KeyW', 'KeyA']));
  let state = await read();
  const target = s => s.parked.find(c => c.id === 'parked:7');
  for (let i = 0; i < 30 && target(state).damage.integrity === 1; i++) {
    await page.evaluate(() => window.hitParkedCar(['KeyW'])); state = await read();
  }
  expect(state.interaction.mounted).toBe('parked:6');
  expect(target(state).occupants).toEqual({});
  expect(target(state).damage.integrity).toBeLessThan(1);
  expect(state.parked.find(c => c.id === 'parked:6').damage.integrity).toBeLessThan(1);
  expect(state.driving).toHaveLength(1);
});
