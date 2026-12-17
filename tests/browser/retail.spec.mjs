import { expect, test } from '@playwright/test';

async function start(page, at) {
  await page.setViewportSize({ width: 900, height: 640 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => {
    let time = 0, id = 0;
    const pending = new Map();
    window.requestAnimationFrame = cb => { pending.set(++id, cb); return id; };
    window.cancelAnimationFrame = key => pending.delete(key);
    window.shopFrames = (count, key) => {
      if (key) window.dispatchEvent(new KeyboardEvent('keydown', { code: key, bubbles: true }));
      for (let frame = 0; frame < count; frame++) {
        time += 125;
        const batch = [...pending.values()];
        pending.clear();
        for (const cb of batch) cb(time);
      }
      if (key) window.dispatchEvent(new KeyboardEvent('keyup', { code: key, bubbles: true }));
    };
  });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/?inspect=1&retail=1&backend=webgl2&quality=low&start=' + at);
  const scene = page.locator('#scene-status');
  await expect(scene).toHaveAttribute('data-state', /^(running|failed)$/, { timeout: 20000 });
  if (await scene.getAttribute('data-state') === 'failed') {
    test.skip(!await page.evaluate(() => Boolean(document.createElement('canvas').getContext('webgl2'))),
      'No usable WebGL 2 context on this host.');
  }
  await expect(scene).toHaveAttribute('data-state', 'running');
  await page.locator('#developer-menu').evaluate(menu => { menu.open = false; });
  const tick = (count, key) => page.evaluate(([n, code]) => window.shopFrames(n, code), [count, key]);
  const read = () => page.locator('#scene-diagnostics').evaluate(out => JSON.parse(out.textContent));
  // Allow the door's neighbouring collision tiles to stream in before E.
  await tick(at.startsWith('door-') ? 10 : 4);
  return { tick, read, errors };
}

for (const [id, name, activity] of [
  ['supermarket', 'Supermarket', 'browse'],
  ['north-front-5', 'Palm Cup Café', 'sit'],
]) {
  test('F077 enters the real ' + name + ' and preserves a shopper across the portal', async ({ page }) => {
    test.setTimeout(110000);
    const { tick, read, errors } = await start(page, 'door-' + id);
    const shop = (data) => data.retail.actors.find(actor => actor.id === id + ':customer');
    const before = await read();
    expect(before.retail.id).toBe(id);
    expect(shop(before)?.activity).toBe('approach');
    await tick(1, 'KeyE');
    await expect(page.locator('.interior-location')).toHaveText(name);
    await expect.poll(async () => { await tick(1); return (await read()).retail.rigs; }, { timeout: 12000 }).toBeGreaterThan(0);
    const inside = await read();
    expect(inside.retail.actors.some(actor => actor.id === id + ':staff')).toBe(true);
    let shopper;
    for (let i = 0; i < 38; i++) {
      await tick(4);
      shopper = shop(await read());
      if (shopper?.activity === activity) break;
    }
    expect(shopper?.activity).toBe(activity);
    expect(shopper.id).toBe(shop(before).id);
    if (activity === 'sit') expect(shopper.pose.retailDrink).toBe(true);
    if (process.env.OPENVICE_RETAIL_SCREENSHOTS)
      await page.getByLabel('Main world view').screenshot({ path: process.env.OPENVICE_RETAIL_SCREENSHOTS + '/' + id + '.png' });
    await tick(1, 'KeyE');
    await expect(page.locator('.interior-location')).toHaveCount(0);
    await expect(page.locator('#scene-status')).toHaveAttribute('data-state', 'running');
    await tick(2);
    expect((await read()).world.worldId).toBe('main-exterior');
    expect((await read()).retail.actors.some(actor => actor.id.endsWith(':staff'))).toBe(false);
    expect(errors).toEqual([]);
  });
}

for (const id of ['sunset-snacks', 'boulevard-food-truck']) {
  test('F077 serves a customer at ' + id + ' without opening an interior', async ({ page }) => {
    test.setTimeout(85000);
    const { tick, read, errors } = await start(page, id);
    const initially = await read();
    expect(initially.retail.id).toBe(id);
    const cast = data => data.retail.actors.filter(actor => actor.id.startsWith(id + ':'));
    expect(cast(initially).map(x => x.activity)).toEqual(['staff', 'approach']);
    if (id === 'boulevard-food-truck') await expect.poll(async () => {
      await tick(1); return (await read()).scenery.models['food-truck-3c4e0e'];
    }, { timeout: 10000 }).toBe('ready');
    let during;
    for (let i = 0; i < 20; i++) {
      await tick(4);
      during = await read();
      if (cast(during).some(x => x.activity === 'order')) break;
    }
    expect(cast(during).map(x => x.activity)).toEqual(['staff', 'order']);
    expect(during.retail.actors.length).toBe(4);
    expect(during.world.worldId).toBe('main-exterior');
    expect(during.retail.rigs).toBe(4);
    if (process.env.OPENVICE_RETAIL_SCREENSHOTS)
      await page.getByLabel('Main world view').screenshot({ path: process.env.OPENVICE_RETAIL_SCREENSHOTS + '/' + id + '.png' });
    const initialZ = during.player.pose.position.z;
    await tick(28, 'KeyW');
    const blockedZ = (await read()).player.pose.position.z;
    expect(blockedZ).toBeLessThan(initialZ - 1);
    expect(blockedZ).toBeGreaterThan(id === 'sunset-snacks' ? -92.22 : -96);
    expect(errors).toEqual([]);
  });
}

test('F113 food streams into only its authored retail scene and clears on exit', async ({ browser }) => {
  test.setTimeout(100000);
  for (const [id, model, count, interior] of [
    ['sunline-diner', 'hamburger-060fd6', 4, true],
    ['north-front-5', 'muffin-e3bd16', 8, true],
    ['supermarket', 'baguette-4eb3a2', 4, true],
    ['sunset-snacks', 'hotdog-4e86d3', 3, false],
  ]) {
    const page = await browser.newPage();
    try {
      const { tick, read, errors } = await start(page, interior ? 'door-' + id : id);
      if (interior) {
        expect((await read()).scenery.models[model]).toBeUndefined();
        await tick(1, 'KeyE');
        await expect(page.locator('.interior-location')).toBeVisible({ timeout: 15000 });
        await expect(page.locator('#scene-status')).toHaveAttribute('data-state', 'running');
      }
      const foodCount = async () => {
        await tick(1);
        const { scenery } = await read();
        return scenery.models[model] === 'ready'
          ? scenery.placed.filter(key => key.startsWith('food:' + id + ':')).length : 0;
      };
      await expect.poll(foodCount, { timeout: 10000 }).toBe(count);
      if (interior) {
        await tick(1, 'KeyE');
        await expect(page.locator('.interior-location')).toHaveCount(0, { timeout: 15000 });
        await expect(page.locator('#scene-status')).toHaveAttribute('data-state', 'running');
        await tick(2);
        expect((await read()).scenery.models[model]).toBeUndefined();
      }
      expect(errors).toEqual([]);
    } finally { await page.close(); }
  }
});
