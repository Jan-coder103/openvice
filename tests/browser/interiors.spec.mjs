import { selectGraphicsQuality } from './quality-settings.mjs';
import { expect, test } from '@playwright/test';

const rooms = [
  ['marina', 'Marina office', 'F061/F062'],
  ['supermarket', 'Supermarket', 'F061/F062'],
  ['harbor-west-1', 'House', 'F071'],
  ['harbor-east-1', 'Local shop', 'F071'],
  ['fuel-station', 'Fuel station', 'F071'],
];

for (const [id, name, feature] of rooms) {
  test(`${feature} transfer through the real ${name} doors without overlapping scenes`, async ({ page }) => {
    test.setTimeout(80000);
    if (id === 'marina') await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 1000, height: 700 });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(() => {
      let time = 0, id = 0;
      const pending = new Map();
      window.requestAnimationFrame = cb => { pending.set(++id, cb); return id; };
      window.cancelAnimationFrame = key => pending.delete(key);
      window.advanceInterior = (frames, keys = []) => {
        for (const code of keys) window.dispatchEvent(new KeyboardEvent('keydown', { code }));
        for (let frame = 0; frame < frames; frame++) {
          time += 125;
          const batch = [...pending.values()];
          pending.clear();
          for (const cb of batch) cb(time);
        }
        for (const code of keys) window.dispatchEvent(new KeyboardEvent('keyup', { code }));
      };
    });
    const advance = (n = 2, keys = []) => page.evaluate(([n, keys]) => window.advanceInterior(n, keys), [n, keys]);
    const read = () => page.locator('#scene-diagnostics').evaluate(out => JSON.parse(out.textContent));
    const status = page.locator('#scene-status');
    const hint = page.locator('#vehicle-hint');
    const canvas = page.locator('#world-view > canvas');
    await page.goto(`/?inspect=1&start=door-${id}&quality=low&backend=webgl2`);
    await expect(status).toHaveAttribute('data-state', /^(running|failed)$/, { timeout: 20000 });
    if (await status.getAttribute('data-state') === 'failed')
      test.skip(!await page.evaluate(() => Boolean(document.createElement('canvas').getContext('webgl2'))), 'WebGL 2 unavailable.');
    await expect(status).toHaveAttribute('data-state', 'running');
    await page.locator('#developer-menu').evaluate(menu => { menu.open = false; });
    await advance(6);
    await expect(hint).toHaveText('E · Enter ' + name);
    const exterior = await read();
    expect(exterior.world.worldId).toBe('main-exterior');
    // Dry concrete at the marina door is walking, never swimming.
    if (id === 'marina') expect(exterior.player.locomotion).toBe('walking');
    expect(exterior.streaming.active).toBeGreaterThan(0);
    let firstRoom;
    for (let trip = 0; trip < 2; trip++) {
      await advance(1, ['KeyE']);
      await expect(page.locator('.interior-location')).toHaveText(name, { timeout: 15000 });
      await expect(status).toHaveAttribute('data-state', 'running');
      await expect(canvas).toHaveCount(1);
      const inside = await read();
      expect(inside.world.worldId).toBe('interior-' + id);
      expect(inside.terrainTiles).toBe(0);
      expect(inside.qualityTier).toBe(id === 'marina' && trip === 1 ? 'balanced' : 'low');
      expect(inside.physics.characters).toBe(1);
      expect(inside.health).toEqual(exterior.health);
      const identity = { tile: inside.world.playerTile.id, bodies: inside.physics.bodies, pose: inside.player.pose };
      if (firstRoom) expect(identity).toEqual(firstRoom);
      else firstRoom = identity;
      await expect(hint).toHaveText('E · Exit ' + name);
      if (trip === 0) {
        if (id === 'marina') {
          await selectGraphicsQuality(page, 'balanced');
          await advance(1);
          expect((await read()).qualityTier).toBe('balanced');
        }
        await expect.poll(async () => { await advance(1); return (await read()).playerArt.state; },
          { timeout: 10000 }).toBe('ready');
        if (process.env.OPENVICE_INTERIOR_SCREENSHOTS)
          await page.screenshot({path: process.env.OPENVICE_INTERIOR_SCREENSHOTS + '/' + id + '.png'});
        // Walking north really changes local position; walking back south meets the solid room edge.
        await advance(4, ['KeyW']);
        expect((await read()).player.pose.position.z).toBeLessThan(inside.player.pose.position.z - 1);
        await advance(14, ['KeyS']);
        const position = (await read()).player.pose.position;
        expect(position.z).toBeLessThan(id === 'marina' ? 3.45 : id === 'supermarket' ? 5.45 : inside.player.pose.position.z + 1.15);
        expect(position.z).toBeGreaterThan(inside.player.pose.position.z);
        await expect(hint).toHaveText('E · Exit ' + name);
      }
      if (trip === 1) break;
      await advance(1, ['KeyE']);
      await expect(page.locator('.interior-location')).toHaveCount(0, { timeout: 15000 });
      await expect(status).toHaveAttribute('data-state', 'running', { timeout: 15000 });
      await advance(5);
      await expect(canvas).toHaveCount(1);
      const outside = await read();
      expect(outside.world.playerTile.id).toBe(exterior.world.playerTile.id);
      expect(outside.qualityTier).toBe(id === 'marina' ? 'balanced' : 'low');
      expect(outside.player.pose.position.x).toBeCloseTo(exterior.player.pose.position.x, 2);
      expect(outside.player.pose.position.z).toBeCloseTo(exterior.player.pose.position.z, 2);
      await expect(hint).toHaveText('E · Enter ' + name);
    }
    await page.locator('#developer-menu').evaluate(menu => { menu.open = true; });
    await page.getByRole('button', { name: 'Stop scene' }).click();
    await expect(status).toHaveAttribute('data-state', 'stopped');
    await expect(canvas).toHaveCount(0);
    const dead = await read();
    expect(dead.world.disposed).toBe(true);
    expect(dead.physics.bodies).toBe(0);
    expect(dead.gpuBytes).toBe(0);
    await page.getByRole('button', { name: 'Start scene' }).click();
    await expect(status).toHaveAttribute('data-state', 'running', { timeout: 15000 });
    await advance(4);
    expect((await read()).world.worldId).toBe('main-exterior');
    await expect(canvas).toHaveCount(1);
    expect(errors).toEqual([]);
  });
}
