import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';

const URL = '/?inspect=1&start=marina-charter&save=1&time=day&quality=balanced&backend=webgl2';
const SAVE = 'openvice.progress.inspection';

async function setup(page, balance) {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewportSize({ width: 1200, height: 800 });
  await page.addInitScript(({ key, balance }) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({
      version: 1, place: null, balance, completedDeliveries: [], vehicleDeliveries: 0, garage: null,
    }));
    let time = 0, id = 0;
    const pending = new Map();
    window.requestAnimationFrame = callback => { pending.set(++id, callback); return id; };
    window.cancelAnimationFrame = id => pending.delete(id);
    window.stepMarina = (frames, codes, frameMs) => {
      for (const code of codes) window.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true }));
      for (let i = 0; i < frames; i++) {
        time += frameMs;
        const batch = [...pending.values()];
        pending.clear();
        for (const callback of batch) callback(time);
      }
      for (const code of codes) window.dispatchEvent(new KeyboardEvent('keyup', { code, bubbles: true }));
    };
  }, { key: SAVE, balance });
  const read = () => page.locator('#scene-diagnostics').evaluate(out => JSON.parse(out.textContent));
  const advance = (n = 1, codes = [], ms = 1000 / 30) =>
    page.evaluate(([n, codes, ms]) => window.stepMarina(n, codes, ms), [n, codes, ms]);
  const ready = async () => {
    const status = page.locator('#scene-status');
    await expect(status).toHaveAttribute('data-state', /^(running|failed)$/, { timeout: 25000 });
    if (await status.getAttribute('data-state') === 'failed') {
      test.skip(!await page.evaluate(() => Boolean(document.createElement('canvas').getContext('webgl2'))), 'No usable WebGL 2 context.');
    }
    await expect(status).toHaveAttribute('data-state', 'running');
    await page.locator('#developer-menu').evaluate(menu => { menu.open = false; });
    await expect.poll(async () => { await advance(6); return (await read()).physics.steps; }).toBeGreaterThan(8);
  };
  const walk = async (axis, target) => {
    for (let i = 0; i < 80; i++) {
      const current = (await read()).player.pose.position[axis];
      if (Math.abs(current - target) < .24) return;
      const positive = current < target;
      const key = axis === 'x' ? positive ? 'KeyD' : 'KeyA' : positive ? 'KeyS' : 'KeyW';
      await advance(1, [key], 95);
    }
    throw Error('Could not reach ' + axis + '=' + target + ': ' + JSON.stringify((await read()).player.pose.position));
  };
  await page.goto(URL);
  await ready();
  return { read, advance, walk, ready, errors };
}

async function photo(page, name) {
  const dir = process.env.OPENVICE_MARINA_SCREENSHOTS;
  if (!dir) return;
  await mkdir(dir, { recursive: true });
  await page.screenshot({ path: join(dir, name + '.png') });
}

test('F084 rents once, reloads, boards the charter at its slip and returns it without a refund', async ({ page }) => {
  test.setTimeout(150000);
  const { read, advance, walk, ready, errors } = await setup(page, 90);
  const dialog = page.getByRole('dialog', { name: 'Harbor Charters' });
  expect((await read()).marina.charter).toBeNull();
  await advance(2, ['KeyE']);
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Buy boat for $350' })).toBeDisabled();
  const rent = dialog.getByRole('button', { name: 'Rent boat for $60' });
  await expect(rent).toBeEnabled();
  await photo(page, 'Hafen-Charter');
  await rent.click();
  await rent.click(); // Queue twice before the fixed-step action is processed.
  await advance(4);
  expect((await read()).marina.charter).toBe('rented');
  expect((await read()).wallet.balance).toBe(30);
  await expect(rent).toBeHidden();

  // Reload the real save; the rental is still active and hasn't charged again.
  await page.reload();
  await ready();
  let state = await read();
  expect(state.marina.charter).toBe('rented');
  expect(state.wallet.balance).toBe(30);
  expect(state.marina.boat).not.toBeNull();
  await expect.poll(async () => {
    await advance(2);
    return (await read()).scenery.placed.filter(id => id === 'boat:charter').length;
  }).toBe(1);

  await walk('x', 321.35);
  await walk('z', -235.5);
  await expect(page.locator('#vehicle-hint')).toContainText('Board charter boat');
  await photo(page, 'Hafen-Chartersteg');
  await advance(2, ['KeyE']);
  state = await read();
  expect(state.interaction.mounted).toBe('boat:charter');
  expect(state.marina.boat.occupants).toEqual({ driver: 'player' });
  const { position: origin, rotation } = state.marina.boat.pose;
  const yaw = 2 * Math.atan2(rotation.y, rotation.w);
  const forward = { x: Math.sin(yaw), z: Math.cos(yaw) };

  // Drive away, then use opposite throttle to return along the same corridor.
  await advance(20, ['KeyW'], 100);
  state = await read();
  const launched = state.marina.boat.pose.position;
  expect(Math.hypot(launched.x - origin.x, launched.z - origin.z)).toBeGreaterThan(3);
  expect(state.marina.boat.dockable).toBe(false);
  await photo(page, 'Hafen-Ausfahrt');
  for (let i = 0; i < 130; i++) {
    state = await read();
    if (state.marina.boat.dockable) break;
    const { pose, vx, vz } = state.marina.boat;
    const distance = (pose.position.x - origin.x) * forward.x + (pose.position.z - origin.z) * forward.z;
    const desired = Math.max(-2, Math.min(2, -distance * 1.1));
    await advance(1, [vx * forward.x + vz * forward.z < desired ? 'KeyW' : 'KeyS'], 100);
  }
  state = await read();
  expect(state.marina.boat.dockable, JSON.stringify(state.marina.boat)).toBe(true);
  await advance(2, ['KeyE']);
  state = await read();
  expect(state.interaction.mounted).toBeNull();
  expect(state.player.groundSurface).toBe('wood');

  await walk('z', -227.6);
  await walk('x', 318.9);
  await advance(2, ['KeyE']);
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Return rental' }).click();
  await advance(4);
  state = await read();
  expect(state.marina.charter).toBeNull();
  expect(state.marina.boat.occupants).toEqual({});
  expect(state.wallet.balance).toBe(30);
  expect(state.scenery.placed.filter(id => id === 'boat:charter')).toHaveLength(1);
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(dialog).toBeHidden();
  await advance(2);
  // The courtesy display is not free to board.
  await walk('x', 321.35);
  await walk('z', -235.5);
  await advance(2, ['KeyE']);
  expect((await read()).interaction.mounted).toBeNull();
  await page.reload();
  await ready();
  state = await read();
  expect(state.marina.charter).toBeNull();
  expect(state.marina.boat.occupants).toEqual({});
  expect(state.wallet.balance).toBe(30);
  expect(errors).toEqual([]);
});

test('F084 a purchased charter survives reload as one boat and is not returnable', async ({ page }) => {
  test.setTimeout(90000);
  const { read, advance, ready, errors } = await setup(page, 410);
  const dialog = page.getByRole('dialog', { name: 'Harbor Charters' });
  await advance(2, ['KeyE']);
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Buy boat for $350' }).click();
  await advance(4);
  expect((await read()).marina.charter).toBe('owned');
  expect((await read()).wallet.balance).toBe(60);
  await expect(dialog.getByRole('button', { name: 'Return rental' })).toBeHidden();
  await page.reload();
  await ready();
  await expect.poll(async () => {
    await advance(2);
    return (await read()).scenery.placed.filter(id => id === 'boat:charter').length;
  }).toBe(1);
  const state = await read();
  expect(state.marina.charter).toBe('owned');
  expect(state.wallet.balance).toBe(60);
  expect(state.boating).not.toBeNull(); // Public skiff still exists independently.
  expect(errors).toEqual([]);
});

test('F115 rents, boards, drives and returns the jet ski', async ({ page }) => {
  test.setTimeout(150000);
  const { read, advance, walk, errors } = await setup(page, 90);
  const dialog = page.getByRole('dialog', { name: 'Harbor Charters' });
  await advance(2, ['KeyE']);
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Rent jet ski for $40' }).click();
  await advance(4);
  let state = await read();
  expect(state.marina.jetSkiRented).toBe(true);
  expect(state.wallet.balance).toBe(50);
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(dialog).toBeHidden();
  await walk('x', 321.35);
  await walk('z', -240.6);
  await expect(page.locator('#vehicle-hint')).toContainText('Board jet ski');
  await advance(2, ['KeyE']);
  state = await read();
  expect(state.interaction.mounted).toBe('jet-ski:charter');
  const origin = state.marina.jetSki.pose.position;
  await advance(24, ['KeyW'], 100);
  state = await read();
  const launched = state.marina.jetSki.pose.position;
  expect(Math.hypot(launched.x - origin.x, launched.z - origin.z)).toBeGreaterThan(4);
  for (let i = 0; i < 160; i++) {
    state = await read();
    if (state.marina.jetSki.dockable) break;
    const { pose, vx, vz } = state.marina.jetSki;
    const yaw = 2 * Math.atan2(pose.rotation.y, pose.rotation.w);
    const forward = { x: Math.sin(yaw), z: Math.cos(yaw) };
    const distance = (pose.position.x - origin.x) * forward.x + (pose.position.z - origin.z) * forward.z;
    const desired = Math.max(-1.6, Math.min(1.6, -distance * 1.1));
    await advance(1, [vx * forward.x + vz * forward.z < desired ? 'KeyW' : 'KeyS'], 100);
  }
  state = await read();
  expect(state.marina.jetSki.dockable, JSON.stringify(state.marina.jetSki)).toBe(true);
  await advance(2, ['KeyE']);
  state = await read();
  expect(state.interaction.mounted).toBeNull();
  expect(state.player.groundSurface).toBe('wood');
  await walk('z', -227.6);
  await walk('x', 318.9);
  await advance(2, ['KeyE']);
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Return jet ski rental' }).click();
  await advance(4);
  state = await read();
  expect(state.marina.jetSkiRented).toBe(false);
  expect(state.wallet.balance).toBe(50);
  expect(errors).toEqual([]);
});
