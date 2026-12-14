import { expect,test } from '@playwright/test';

async function start(page, at, time, running = false) {
  await page.setViewportSize({width:1024,height:680});
  await page.addInitScript(() => {
    let time = 0, id = 0;
    const queue = new Map();
    window.requestAnimationFrame = cb => { queue.set(++id,cb); return id; };
    window.cancelAnimationFrame = key => queue.delete(key);
    window.routineFrame = (count, key, dt) => {
      if (key) window.dispatchEvent(new KeyboardEvent('keydown',{code:key,bubbles:true}));
      for (let frame=0; frame<count; ++frame) {
        time += dt;
        const batch = [...queue.values()];
        queue.clear();
        for (const cb of batch) cb(time);
      }
      if (key) window.dispatchEvent(new KeyboardEvent('keyup',{code:key,bubbles:true}));
    };
  });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('/?inspect=1&routines=1&retail=1&backend=webgl2&quality=balanced&start='+at+'&time='+time+(running?'&clock=run':''));
  const status = page.locator('#scene-status');
  await expect(status).toHaveAttribute('data-state',/^(running|failed)$/,{timeout:25000});
  if (await status.getAttribute('data-state') === 'failed') {
    test.skip(!await page.evaluate(() => Boolean(document.createElement('canvas').getContext('webgl2'))),
      'No usable WebGL 2 context on this host.');
  }
  await expect(status).toHaveAttribute('data-state','running');
  await page.locator('#developer-menu').evaluate(menu => {menu.open = false;});
  const tick = (count=1,key=null,dt=125) => page.evaluate(([n,k,ms])=>window.routineFrame(n,k,ms),[count,key,dt]);
  const read = () => page.locator('#scene-diagnostics').evaluate(out=>JSON.parse(out.textContent));
  await tick(8);
  return { tick,read,errors };
}

test('F079 mid-visit dusk transition and a quiet nighttime supermarket', async ({page}) => {
  // Start a noon visit, then cross into dusk without discarding the shopper.
  const day = await start(page,'door-supermarket','239',true);
  const customer = data => data.retail.actors.find(a=>a.id==='supermarket:customer');
  const first = await day.read();
  expect(first.routines.phase).toBe('day');
  expect(customer(first)?.activity).toBe('approach');
  await day.tick(4);
  const later = await day.read();
  expect(later.routines.phase).toBe('dusk');
  expect(customer(later)?.id).toBe(customer(first)?.id);
  await day.tick(1,'KeyE');
  await expect(page.locator('.interior-location')).toHaveText('Supermarket');
  expect(day.errors).toEqual([]);

  const night = await start(page,'door-supermarket','night');
  const atNight = await night.read();
  expect(atNight.routines.phase).toBe('night');
  expect(atNight.routines.retailBreaks).toContain('supermarket');
  expect(customer(atNight)).toBeUndefined();
  expect(atNight.routines.schedule.traffic).toBeLessThan(first.routines.schedule.traffic);
  expect(atNight.routines.schedule.residents).toBeLessThan(first.routines.schedule.residents);
  expect(night.errors).toEqual([]);
});

test('F079 streams overnight pull-offs only after ready ground without replacing regular cars', async ({page}) => {
  const day = await start(page,'routine-parking','day');
  await day.tick(12);
  const mid = await day.read();
  expect(mid.routines.overnight).toEqual([]);
  const night = await start(page,'routine-parking','night');
  let after;
  await expect.poll(async () => {
    await night.tick(3);
    after = await night.read();
    return after.routines.overnight.some(c=>c.id === 'overnight:18');
  }).toBe(true);
  expect(after.routines.overnight.length).toBeLessThanOrEqual(3);
  expect(after.parked.every(c=>!c.id.startsWith('overnight:'))).toBe(true);
  expect(after.traffic.live.length).toBeLessThanOrEqual(2);
  expect(night.errors).toEqual([]);
});

test('F079 a daytime visit reaches the real supermarket aisle', async ({page}) => {
  const {tick,read,errors}=await start(page,'door-supermarket','day');
  await tick(1,'KeyE');
  await expect(page.locator('.interior-location')).toHaveText('Supermarket');
  await expect.poll(async () => {
    await tick(4);
    return (await read()).retail.actors.some(actor=>actor.activity==='browse');
  },{timeout:18000}).toBe(true);
  await expect.poll(async () => {
    await tick(1);
    return (await read()).retail.rigs;
  }).toBe(2);
  if (process.env.OPENVICE_ROUTINE_SCREENSHOT) {
    await tick(6);
    await page.screenshot({path:process.env.OPENVICE_ROUTINE_SCREENSHOT});
  }
  expect(errors).toEqual([]);
});
