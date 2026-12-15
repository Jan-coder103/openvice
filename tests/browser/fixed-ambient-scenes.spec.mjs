import { expect, test } from '@playwright/test';

const cases = [
  ['harbor-musician', ['musician', 'listener']],
  ['boulevard-market', ['vendor', 'shopper']],
  ['south-beachgoers', ['beachgoer', 'beachgoer', 'beachgoer']],
  ['east-beachgoers', ['beachgoer', 'beachgoer', 'beachgoer']],
  ['coast-joggers', ['jogger', 'jogger', 'jogger']],
  ['neighborhood-playground', ['child', 'child']],
];

async function openStreetLife(page, id, {time='day',weather}={}) {
  await page.setViewportSize({ width: 1080, height: 720 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => {
    let time = 0, id = 0;
    const pending = new Map();
    window.requestAnimationFrame = cb => { pending.set(++id, cb); return id; };
    window.cancelAnimationFrame = key => pending.delete(key);
    window.advanceStreetLife = (count, key) => {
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
  await page.goto('/?inspect=1&street-life=1&backend=webgl2&quality=high&camera=calibrated&start=' + id + '&time=' + time + (weather ? '&weather=' + weather : ''));
  const status = page.locator('#scene-status');
  await expect(status).toHaveAttribute('data-state', /^(running|failed)$/, { timeout: 20000 });
  if (await status.getAttribute('data-state') === 'failed') {
    test.skip(!await page.evaluate(() => Boolean(document.createElement('canvas').getContext('webgl2'))),
      'No usable WebGL 2 context on this host.');
  }
  await expect(status).toHaveAttribute('data-state', 'running');
  await page.locator('#developer-menu').evaluate(menu => { menu.open = false; });
  const read = () => page.locator('#scene-diagnostics').evaluate(out => JSON.parse(out.textContent));
  const tick = (count, key) => page.evaluate(([n, code]) => window.advanceStreetLife(n, code), [count, key]);
  return { read, tick, errors };
}

for (const [id, roles] of cases) {
  test((id.includes('beachgoers') ? 'F090' : 'F080') + ' streams the authored ' + id + ' scene on the original island', async ({ page }) => {
    const { read, tick, errors } = await openStreetLife(page,id);
    await expect.poll(async () => { await tick(1); return (await read()).fixedAmbient.rigs; }, {timeout: 20000})
      .toBeGreaterThanOrEqual(roles.length);
    const before = await read();
    expect(before.world.worldId).toBe('main-exterior');
    expect(before.fixedAmbient.id).toBe(id);
    expect(before.fixedAmbient.actors.map(actor => actor.role)).toEqual(roles);
    if (id === 'coast-joggers') {
      await tick(3);
      const after = await read();
      expect(after.fixedAmbient.actors[0].pose.x).not.toBe(before.fixedAmbient.actors[0].pose.x);
    } else {
      expect(before.fixedAmbient.fixtures).toBeGreaterThan(0);
    }
    if (process.env.OPENVICE_AMBIENT_SCREENSHOTS) {
      await tick(3);
      await page.getByLabel('Main world view').screenshot({ path: process.env.OPENVICE_AMBIENT_SCREENSHOTS + '/' + id + '.png' });
    }
    if (id === 'boulevard-market') {
      // The stall and visitors are decorative and never enter the collision world.
      await tick(32, 'KeyW');
      const after = await read();
      expect(after.player.pose.position.z).toBeLessThan(before.player.pose.position.z - 5);
      expect(after.fixedAmbient.id).toBe(id);
    }
    expect(errors).toEqual([]);
  });
}

test('F090 a real shower thins the daytime beach without removing its fixtures',async({page})=>{
  const {read,tick,errors}=await openStreetLife(page,'south-beachgoers',{weather:'cycle'});
  await expect.poll(async()=>{ await tick(1);return (await read()).fixedAmbient.actors.length; }).toBe(3);
  const before=await read();
  expect(before.weather.precipitation).toBeLessThan(.19);
  await expect.poll(async()=>{ await tick(3);return (await read()).weather.precipitation; },{timeout:20000}).toBeGreaterThan(.6);
  const after=await read();
  expect(after.fixedAmbient.id).toBe('south-beachgoers');
  expect(after.fixedAmbient.actors.map(p=>p.id)).toEqual(['south-beachgoers:on-towel']);
  expect(after.fixedAmbient.fixtures).toBe(before.fixedAmbient.fixtures);
  if(process.env.OPENVICE_AMBIENT_SCREENSHOTS)
    await page.getByLabel('Main world view').screenshot({path:process.env.OPENVICE_AMBIENT_SCREENSHOTS+'/Suedstrand-Regen.png'});
  expect(errors).toEqual([]);
});

test('F090 night leaves one shoreline walker and both beach shelters',async({page})=>{
  const {read,tick,errors}=await openStreetLife(page,'south-beachgoers',{time:'night'});
  await expect.poll(async()=>{ await tick(1);return (await read()).fixedAmbient.actors.length; }).toBe(1);
  const shot=await read();
  expect(shot.fixedAmbient.actors[0].id).toBe('south-beachgoers:shore-walker');
  expect(shot.fixedAmbient.fixtures).toBe(20);
  if(process.env.OPENVICE_AMBIENT_SCREENSHOTS)
    await page.getByLabel('Main world view').screenshot({path:process.env.OPENVICE_AMBIENT_SCREENSHOTS+'/Suedstrand-Nacht.png'});
  expect(errors).toEqual([]);
});
