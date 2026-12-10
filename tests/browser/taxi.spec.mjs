import {test, expect} from '@playwright/test';

test('F046 rides in the traffic taxi without taking its controls and exits on supported ground', async ({page}) => {
  test.setTimeout(120_000);
  await page.setViewportSize({width:950,height:650});
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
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

  // The driver accelerates and follows the road even while the passenger holds
  // brake and steer keys. The camera target and player tile follow this same car.
  await advance(30,['KeyS','KeyA']);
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

  await page.locator('#stop-scene').click();
  await expect(status).toHaveAttribute('data-state','stopped');
  const released = await read();
  expect(released.traffic.live).toHaveLength(0);
  expect(released.physics.bodies).toBe(0);
  expect(released.gpuBytes).toBe(0);
  expect(errors).toEqual([]);
});
