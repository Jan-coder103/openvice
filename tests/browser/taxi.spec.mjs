import {test, expect} from '@playwright/test';
import { getTaxiInspection } from '../../src/traffic/residency.ts';
import { sampleLane } from '../../src/traffic/lanes.ts';
import { ISLAND_BOUNDS } from '../../src/world/island.ts';
import { projectToMinimap } from '../../src/ui/minimap.ts';

async function installTaxiClock(page) {
  await page.addInitScript(() => {
    let time = 0, id = 0;
    const queue = new Map();
    window.requestAnimationFrame = cb => { queue.set(++id,cb); return id; };
    window.cancelAnimationFrame = key => queue.delete(key);
    window.taxiFrames = (count,codes) => {
      for (const code of codes) window.dispatchEvent(new KeyboardEvent('keydown',{code,bubbles:true}));
      for (let i=0; i<count; i++) {
        time += 100;
        const callbacks = [...queue.values()];
        queue.clear();
        for (const cb of callbacks) cb(time);
      }
      for (const code of codes) window.dispatchEvent(new KeyboardEvent('keyup',{code,bubbles:true}));
    };
  });
}

test('F046 closes the taxi map without choosing and can still request a safe stop', async ({page}) => {
  test.setTimeout(120_000);
  await page.setViewportSize({width:760,height:520});
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await installTaxiClock(page);

  const status = page.locator('#scene-status');
  const hint = page.locator('#vehicle-hint');
  const read = () => page.locator('#scene-diagnostics').evaluate(el => JSON.parse(el.textContent));
  const advance = (n,codes=[]) => page.evaluate(([n,codes]) => window.taxiFrames(n,codes),[n,codes]);
  const taxi = state => state.traffic.live.find(actor => actor.taxi);
  await page.goto('/?inspect=1&start=taxi&quality=low&backend=webgl2');
  await expect(status).toHaveAttribute('data-state',/^(running|failed)$/);
  if (await status.getAttribute('data-state') === 'failed') {
    test.skip(!await page.evaluate(() => Boolean(document.createElement('canvas').getContext('webgl2'))),'No usable WebGL 2 context.');
  }
  await expect(status).toHaveAttribute('data-state','running');

  await advance(2);
  await expect(hint).toHaveText('E · Hail taxi');
  const initial = taxi(await read());
  expect(initial.taxi.occupants).toEqual({driver:`npc:${initial.id}`});
  await advance(1,['KeyE']);
  expect(taxi(await read()).taxi.phase).toBe('pickup');
  await advance(4);
  await advance(12,['KeyW','KeyA']);
  await expect(hint).toHaveText('E · Ride as taxi passenger');
  await advance(1,['KeyE']);
  const boarded = await read();
  expect(boarded.interaction.taxiPassenger).toBe(true);
  expect(boarded.player.locomotion).toBe('seated');
  expect(boarded.playerArt.transfer?.phase).toBe('enter');
  expect(taxi(boarded).taxi.occupants).toEqual({driver:`npc:${initial.id}`,passenger:'player'});
  expect(boarded.driving).toHaveLength(0);

  const map = page.getByRole('dialog',{ name: 'Choose a taxi destination' });
  await expect(map).toBeVisible();
  expect(taxi(boarded).taxi.phase).toBe('selecting');
  await advance(10);
  expect(taxi(await read()).progress).toBeCloseTo(taxi(boarded).progress,1);
  await page.keyboard.press('Escape');
  await expect(map).toBeHidden();

  // The driver accelerates and follows the road even while the passenger holds
  // brake and steer keys. The camera target and player tile follow this same car.
  for(let i=0;i<6;i++) await advance(5,['KeyS','KeyA']);
  const riding = await read(), moving = taxi(riding);
  expect(moving.id).toBe(initial.id);
  expect(moving.progress).toBeGreaterThan(taxi(boarded).progress+8);
  expect(Math.hypot(moving.vx,moving.vz)).toBeGreaterThan(5);
  expect(riding.player.pose).toEqual(moving.pose);
  const {x,z} = moving.pose.position;
  expect(riding.streaming.tiles.find(tile => tile.id.endsWith(`:${Math.floor(x/20)},${Math.floor(z/20)}`))?.protected).toBe(true);

  await advance(1,['KeyE']);
  const stopping = await read();
  expect(stopping.interaction.taxiPassenger).toBe(true);
  expect(stopping.playerArt.transfer).toBeNull();
  expect(taxi(stopping).taxi.phase).toBe('dropoff');
  await expect(hint).toHaveText('Taxi · Finding a safe stop');
  for (let i=0; i<10 && (await read()).interaction.taxiPassenger; i++) await advance(3);
  const walking = await read(), stopped = taxi(walking);
  expect(walking.interaction.taxiPassenger).toBe(false);
  expect(walking.player.locomotion).toBe('walking');
  expect(walking.playerArt.transfer?.phase).toBe('exit');
  expect(walking.player.groundSurface).toBe('concrete');
  expect(stopped.id).toBe(initial.id);
  expect(stopped.taxi.occupants).toEqual({driver:`npc:${initial.id}`});
  expect(Math.hypot(stopped.vx,stopped.vz)).toBeLessThanOrEqual(.35);
  expect(Math.hypot(walking.player.pose.position.x-stopped.pose.position.x,
    walking.player.pose.position.z-stopped.pose.position.z)).toBeGreaterThan(1.6);

  await page.locator('#stop-scene').evaluate(button=>button.click());
  await expect(status).toHaveAttribute('data-state','stopped');
  const released = await read();
  expect(released.traffic.live).toHaveLength(0);
  expect(released.physics.bodies).toBe(0);
  expect(released.gpuBytes).toBe(0);
  expect(errors).toEqual([]);
});

test('F046 mobile taxi map picks a reachable paved stop and awaits safe passenger exit', async ({browser}) => {
  test.setTimeout(120_000);
  const context = await browser.newContext({hasTouch:true,viewport:{width:720,height:390}});
  const page = await context.newPage();
  const status = page.locator('#scene-status');
  const dialog = page.getByRole('dialog',{ name:'Choose a taxi destination' });
  const button = name=>page.getByRole('button',{name,exact:true});
  const tap = async name => {
    await expect(button(name)).toBeVisible();
    const box=await button(name).boundingBox();
    await page.touchscreen.tap(box.x+box.width/2,box.y+box.height/2);
  };
  const read = () => page.locator('#scene-diagnostics').evaluate(el => JSON.parse(el.textContent));
  const advance = (n,codes=[]) => page.evaluate(([n,codes]) => window.taxiFrames(n,codes),[n,codes]);
  const taxi = state => state.traffic.live.find(actor => actor.taxi);
  await installTaxiClock(page);
  try {
    await page.goto('/?inspect=1&start=taxi&quality=low&backend=webgl2');
    await expect(status).toHaveAttribute('data-state',/^(running|failed)$/);
    if (await status.getAttribute('data-state') === 'failed') {
      test.skip(!await page.evaluate(() => Boolean(document.createElement('canvas').getContext('webgl2'))),'No usable WebGL 2 context.');
    }
    await expect(status).toHaveAttribute('data-state','running');
    await advance(2);
    await tap('Hail taxi');
    await advance(5);
    await advance(12,['KeyW','KeyA']);
    await tap('Board taxi');
    await advance(1);
    await expect(dialog).toBeVisible();
    const boarded=taxi(await read());
    const route=getTaxiInspection().candidate.lane;
    const goalProgress=boarded.progress+26;
    const goal=projectToMinimap(sampleLane(route,goalProgress),ISLAND_BOUNDS);
    const image=dialog.getByRole('img',{name:'North-up map of the island'});
    const box=await image.boundingBox();
    await page.touchscreen.tap(box.x+goal.x*box.width,box.y+goal.z*box.height);
    await expect(dialog).toBeHidden();
    for(let i=0;i<20 && await button('Exit taxi').count()===0;i++) await advance(5);
    await expect(button('Exit taxi')).toBeVisible();
    const arrived=taxi(await read());
    expect(arrived.bodyId).toBe(boarded.bodyId);
    expect(arrived.taxi.occupants.passenger).toBe('player');
    expect(arrived.progress).toBeCloseTo(goalProgress,-1);
    expect(Math.hypot(arrived.vx,arrived.vz)).toBeLessThanOrEqual(.35);
    await tap('Exit taxi');
    await advance(3);
    const left=await read();
    expect(left.interaction.taxiPassenger).toBe(false);
    expect(left.player.locomotion).toBe('walking');
    expect(taxi(left).taxi.occupants).toEqual({driver:boarded.taxi.occupants.driver});
  } finally { await context.close(); }
});
