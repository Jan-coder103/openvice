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
  test.setTimeout(80000);
  const {tick,read,errors}=await start(page,'door-supermarket','day');
  await expect.poll(async () => { await tick(2); return page.locator('#vehicle-hint').textContent(); },
    {timeout:20000}).toBe('E · Enter Supermarket');
  await tick(2,'KeyE');
  await expect(page.locator('.interior-location')).toHaveText('Supermarket',{timeout:15000});
  await expect.poll(async () => {
    await tick(4);
    return (await read()).retail.actors.some(actor=>actor.activity==='browse');
  },{timeout:30000}).toBe(true);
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

test('F108 the actual downtown has a lunch flow and the night cap stays low', async ({page}) => {
  test.setTimeout(120000);
  const day = await start(page,'downtown','day');
  let traffic;
  await expect.poll(async () => {
    await day.tick(5);
    traffic = (await day.read()).traffic;
    return traffic.live.filter(a=>a.lane.startsWith('downtown-') || a.lane.startsWith('boulevard:')).length;
  },{timeout:30000}).toBeGreaterThanOrEqual(2);
  expect(traffic.live.length).toBeLessThanOrEqual(10);
  const night = await start(page,'downtown','night');
  await night.tick(24);
  const quiet = await night.read();
  expect(quiet.traffic.live.length).toBeLessThanOrEqual(2);
  expect(quiet.residents.live.length).toBeLessThanOrEqual(5);
  expect(day.errors).toEqual([]);
  expect(night.errors).toEqual([]);
});

test('F108 one evening diner visitor takes a booth in the real interior', async ({page}) => {
  test.setTimeout(100000);
  const dusk = await start(page,'door-sunline-diner','dusk');
  await expect.poll(async () => { await dusk.tick(2); return page.locator('#vehicle-hint').textContent(); },
    {timeout:24000}).toBe('E · Enter Sunline Diner');
  await dusk.tick(2,'KeyE');
  await expect(page.locator('.interior-location')).toHaveText('Sunline Diner',{timeout:15000});
  await expect.poll(async () => {
    await dusk.tick(12);
    const actors = (await dusk.read()).retail.actors;
    expect(actors.length).toBeLessThanOrEqual(2);
    return actors.find(actor=>actor.id==='sunline-diner:customer')?.activity;
  },{timeout:50000}).toBe('sit');
  expect(dusk.errors).toEqual([]);
});
