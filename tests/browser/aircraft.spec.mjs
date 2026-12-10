import { test, expect } from '@playwright/test';

async function setup(page, start, missingModel) {
  await page.setViewportSize({ width: 900, height: 640 });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  if (missingModel) await page.route(`**/${missingModel}.glb`, route => route.abort());
  await page.addInitScript(() => {
    let time = 0, index = 0;
    const pending = new Map();
    window.requestAnimationFrame = cb => { pending.set(++index, cb); return index; };
    window.cancelAnimationFrame = id => pending.delete(id);
    window.flightFrames = (n, keys = [], frameMs = 1000 / 20) => {
      for (const code of keys) window.dispatchEvent(new KeyboardEvent('keydown', {code, bubbles:true}));
      for (let i=0; i<n; i++) {
        time += frameMs;
        const batch = [...pending.values()];
        pending.clear();
        for (const cb of batch) cb(time);
      }
      for (const code of keys) window.dispatchEvent(new KeyboardEvent('keyup', {code, bubbles:true}));
    };
  });
  const status = page.locator('#scene-status');
  const read = () => page.locator('#scene-diagnostics').evaluate(out => JSON.parse(out.textContent));
  const advance = (n, ...keys) => page.evaluate(([n, keys]) => window.flightFrames(n,keys), [n,keys]);
  await page.goto(`/?inspect=1&start=${start}&backend=webgl2&quality=balanced`);
  await expect(status).toHaveAttribute('data-state', /^(running|failed)$/);
  if (await status.getAttribute('data-state') === 'failed')
    test.skip(!await page.evaluate(() => Boolean(document.createElement('canvas').getContext('webgl2'))), 'No usable WebGL 2 context');
  await expect(status).toHaveAttribute('data-state', 'running');
  await advance(4);
  return { errors, status, read, advance };
}

test('F044 helicopter boards, crosses a streamed tile, returns, lands and releases resources', async ({page}) => {
  test.setTimeout(120_000);
  const { errors, status, read, advance } = await setup(page, 'helicopter');
  await expect.poll(async () => { await advance(1); return (await read()).scenery.models['helicopter-9d1986']; }).toBe('ready');
  await expect(page.locator('#vehicle-hint')).toContainText('Enter helicopter');
  await advance(1, 'KeyE');
  let s = await read();
  const origin = s.aircraft[0];
  const homeTile = s.world.playerTile.id;
  expect(s.interaction.mounted).toBe('air:helicopter');
  expect(s.physics.characters).toBe(0);
  await advance(48, 'Space');
  expect((await read()).aircraft[0].y).toBeGreaterThan(10);
  if (process.env.OPENVICE_CAPTURE) {
    await page.locator('#developer-menu').evaluate(menu => { menu.open = false; });
    await page.screenshot({path:'/tmp/OpenVice-F044-Helikopter.png'});
    await page.locator('#developer-menu').evaluate(menu => { menu.open = true; });
  }
  await advance(1, 'KeyE');
  expect((await read()).interaction.mounted).toBe('air:helicopter');
  for (let i=0; i<10; i++) {
    await advance(8,'KeyW');
    s = await read();
    if (s.aircraft[0].z > origin.z+18) break;
  }
  expect(s.world.playerTile.id).not.toBe(homeTile);
  expect(s.streaming.tiles.find(tile => tile.id === s.world.playerTile.id)?.protected).toBe(true);
  for (let i=0; i<48; i++) {
    s = await read();
    const a = s.aircraft[0];
    const distance = a.z - origin.z;
    if (Math.abs(distance) < 1.1 && Math.abs(a.speed) < .8) break;
    const desired = -Math.min(3, Math.max(-3, distance * 1.7));
    const key = desired < -.4 && a.speed > desired ? 'KeyS' : desired > .4 && a.speed < desired ? 'KeyW' : null;
    await advance(5, ...(key ? [key] : []));
  }
  s = await read();
  expect(Math.abs(s.aircraft[0].z - origin.z)).toBeLessThan(2);
  await advance(100, 'ShiftLeft');
  expect((await read()).aircraft[0].grounded).toBe(true);
  await advance(1, 'KeyE');
  expect((await read()).interaction.mounted).toBeNull();
  expect((await read()).physics.characters).toBe(1);
  await page.getByRole('button',{name:'Stop scene'}).click();
  await expect(status).toHaveAttribute('data-state','stopped');
  s = await read();
  expect(s.aircraft).toEqual([]);
  expect(s.physics.bodies).toBe(0);
  expect(s.gpuBytes).toBe(0);
  expect(errors).toEqual([]);
});
