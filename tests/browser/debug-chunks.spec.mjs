import { test, expect } from '@playwright/test';

test('F3 chunk overview fits the island without changing camera or tile residency', async ({page}) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    let next = 0, time = 0;
    const pending = new Map();
    window.requestAnimationFrame = callback => { pending.set(++next, callback); return next; };
    window.cancelAnimationFrame = id => pending.delete(id);
    window.stepChunkView = (count, elapsed = 50) => {
      for (let frame=0; frame<count; frame++) {
        time += elapsed;
        const batch = [...pending.values()];
        pending.clear();
        for (const callback of batch) callback(time);
      }
    };
  });
  await page.goto('/?inspect=1&quality=low&backend=webgl2');
  const status = page.locator('#scene-status');
  await expect(status).toHaveAttribute('data-state',/^(running|failed)$/,{timeout:20000});
  if (await status.getAttribute('data-state')==='failed') {
    test.skip(!await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2'))),'WebGL 2 unavailable.');
  }
  await expect(status).toHaveAttribute('data-state','running');
  const advance = (n,ms) => page.evaluate(([n,ms])=>window.stepChunkView(n,ms),[n,ms]);
  const read = () => page.locator('#scene-diagnostics').evaluate(out => JSON.parse(out.textContent));
  await advance(6);
  await page.keyboard.press('F3');
  const section = page.locator('.chunk-debug');
  const map = section.getByRole('img',{name:/north-up chunk map/i});
  await expect(map).toBeHidden();
  await section.getByRole('checkbox',{name:'Chunk overview'}).check();
  await advance(7);
  const local = await map.getAttribute('viewBox');
  expect(local.split(' ').map(Number).slice(2)).toEqual([240,160]);
  const observed = await read();
  await expect(map.locator('.chunk-debug__tile')).toHaveCount(observed.streaming.tiles.length);
  await expect(map.locator('[data-protected="true"]')).toHaveCount(observed.streaming.tiles.filter(tile=>tile.protected).length);
  await expect(map.locator('.chunk-debug__camera')).not.toHaveAttribute('width','0');
  await section.getByRole('button',{name:'Fit island'}).click();
  await expect(map).toHaveAttribute('viewBox','-478 -278 956 523');
  // Simulate fresh draws with no elapsed world time to isolate the map toggle from player movement.
  await advance(2,0);
  const after = await read();
  expect(after.camera).toEqual(observed.camera);
  expect(after.streaming).toEqual(observed.streaming);
  await section.getByRole('button',{name:'Fit island'}).click();
  await expect(map).toHaveAttribute('viewBox',local);
  await page.keyboard.press('F3');
  await expect(map).toBeHidden();
  await page.getByRole('button',{name:'Diagnostics (F3)'}).click();
  await expect(map).toBeVisible();
  await page.locator('#stop-scene').evaluate(button=>button.click());
  await expect(status).toHaveAttribute('data-state','stopped');
  await expect(section).toHaveCount(0);
  expect(errors).toEqual([]);
});
