import { selectGraphicsQuality } from './quality-settings.mjs';
import { test, expect } from '@playwright/test';

test('F053 a real crash drains player HP across seats, with a working map and fresh restart', async ({ page }, testInfo) => {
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
  const car = s => s.parked.find(c => c.id === 'parked:8');
  const speed = s => Math.hypot(s.driving[0].vx, s.driving[0].vz);
  await page.goto('/?inspect=1&start=parking&car=parked:8&backend=webgl2&quality=high');
  const status = page.locator('#scene-status');
  await expect(status).toHaveAttribute('data-state', /^(running|failed)$/);
  if (await status.getAttribute('data-state') === 'failed') {
    test.skip(!await page.evaluate(() => Boolean(document.createElement('canvas').getContext('webgl2'))),
      'No usable WebGL 2 graphics context on this host.');
  }
  await expect(status).toHaveAttribute('data-state', 'running');
  const meter=page.getByRole('meter',{name:'Health'});
  await expect(meter).toHaveAttribute('aria-valuenow','100');
  await expect(page.getByRole('button',{name:'Open island map (M)'})).toBeVisible();
  await page.getByRole('button',{name:'Open island map (M)'}).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).not.toBeVisible();
  await advance(2);
  expect(car(await read()).damage.integrity).toBe(1);
  await advance(2, 'KeyE');
  expect((await read()).interaction.mounted).toBe('parked:8');
  let state = await read();
  for (let i = 0; i < 30 && state.health.current === 100; i++) {
    await advance(8, 'KeyW');
    state = await read();
  }
  expect(state.health.current).toBeLessThan(100);
  await expect(meter).toHaveAttribute('aria-valuenow',String(state.health.current));
  const healthValue=state.health.current;
  expect(car(state).damage.accelerationScale).toBeLessThan(1);
  expect(state.vehicleDamage.worn).toContain('parked:8');
  expect(state.vehicleDamage.instances).toBeLessThanOrEqual(state.parked.length * 9);
  await page.screenshot({ path: testInfo.outputPath('health-after-crash.png') });
  await selectGraphicsQuality(page, 'low');
  await advance(2);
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
  expect(state.health.current).toBe(healthValue);
  await advance(2, 'KeyE');
  expect((await read()).interaction.mounted).toBe('parked:8');
  expect(car(await read()).damage).toEqual(health);
  await page.locator('#stop-scene').click();
  await expect(status).toHaveAttribute('data-state', 'stopped');
  const stopped = await read();
  await expect(meter).toHaveCount(0);
  expect(stopped.vehicleDamage).toEqual({ worn: [], smoking: [], instances: 0 });
  expect(stopped.physics.colliders).toBe(0);
  expect(stopped.gpuBytes).toBe(0);
  await page.locator('#start-scene').click();
  await expect(status).toHaveAttribute('data-state', 'running');
  await advance(2);
  expect(car(await read()).damage.integrity).toBe(1);
  await expect(meter).toHaveAttribute('aria-valuenow','100');
  expect((await read()).vehicleDamage.instances).toBe(0);
  expect(errors).toEqual([]);
});
