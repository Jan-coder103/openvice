import { test, expect } from '@playwright/test';

test('F052 loadout, pointer aiming, slower walk, pistol and flying snowball work in the main island', async ({page})=>{
  test.setTimeout(90_000);
  await page.setViewportSize({width:840,height:600});
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  await page.addInitScript(()=>{
    const loop=new Map();let id=0,t=0;
    window.requestAnimationFrame=cb=>{loop.set(++id,cb);return id;};
    window.cancelAnimationFrame=key=>loop.delete(key);
    window.stepCombat=n=>{
      for(let i=0;i<n;i++){
        t+=50;const pending=[...loop.values()];loop.clear();
        for(const cb of pending)cb(t);
      }
    };
  });
  const advance=(n=1)=>page.evaluate(n=>window.stepCombat(n),n);
  const read=()=>page.locator('#scene-diagnostics').evaluate(out=>JSON.parse(out.textContent));
  await page.goto('/?inspect=1&start=props&car=parked:4&backend=webgl2&quality=balanced');
  const status=page.locator('#scene-status');
  await expect(status).toHaveAttribute('data-state',/^(running|failed)$/,{timeout:20000});
  if(await status.getAttribute('data-state')==='failed'){
    test.skip(!await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2'))),'WebGL 2 unavailable.');
  }
  await expect(status).toHaveAttribute('data-state','running');
  await expect.poll(async()=>{await advance(3);return (await read()).physics.steps;},{timeout:20000}).toBeGreaterThan(12);
  await page.locator('#developer-menu').evaluate(menu=>{menu.open=false;});
  expect((await read()).combat.slot).toBe('hands');
  await page.keyboard.down('q');
  const wheel=page.locator('.combat-wheel');
  await expect(wheel).toBeVisible();
  expect(await wheel.getByRole('button').count()).toBe(3);
  await wheel.locator('[data-slot=pistol]').click();
  await page.keyboard.up('q');
  await expect(wheel).not.toBeVisible();
  await page.mouse.move(640,350);
  await advance(2);
  const reticle=page.locator('.combat-reticle'), right=reticle.locator('[data-arm=right]');
  await expect(reticle).toBeVisible();
  const hip=(await right.boundingBox()).x-(await reticle.boundingBox()).x;
  const east=(await read()).playerArt.yaw;
  await page.mouse.move(220,350);await advance(2);
  const west=(await read()).playerArt.yaw;
  expect(Math.sin(east)).toBeGreaterThan(.5);
  expect(Math.sin(west)).toBeLessThan(-.5);
  await page.mouse.move(640,350);
  await page.mouse.click(640,350);
  await advance(2);
  const hipShot=(await read()).combat;
  expect(hipShot.launches).toBe(1);
  expect(hipShot.last).toMatchObject({slot:'pistol',aimed:false});
  await advance(5);
  const start=(await read()).player.pose.position;
  await page.keyboard.down('w');await advance(8);await page.keyboard.up('w');
  const normal=(await read()).player.pose.position;
  await page.mouse.down({button:'right'});
  await advance(1);
  await expect(reticle).toHaveClass(/is-aiming/);
  const tight=(await right.boundingBox()).x-(await reticle.boundingBox()).x;
  expect(tight).toBeLessThan(hip);
  const aimStart=(await read()).player.pose.position;
  await page.keyboard.down('w');await advance(8);await page.keyboard.up('w');
  const slow=(await read()).player.pose.position;
  expect(Math.hypot(slow.x-aimStart.x,slow.z-aimStart.z)).toBeLessThan(Math.hypot(normal.x-start.x,normal.z-start.z)*.74);
  await page.mouse.down({button:'left'});await page.mouse.up({button:'left'});await advance(2);
  const aimShot=(await read()).combat;
  expect(aimShot.launches).toBe(2);
  expect(aimShot.last).toMatchObject({slot:'pistol',aimed:true});
  expect(Math.abs(aimShot.last.offset)).toBeLessThan(.0381);
  await page.mouse.up({button:'right'});

  await page.keyboard.down('q');await wheel.locator('[data-slot=snowball]').click();await page.keyboard.up('q');
  await page.mouse.click(620,395);await advance(5);
  const flying=(await read()).combat;
  expect(flying.last.slot).toBe('snowball');expect(flying.liveSnowballs).toBe(1);
  await advance(25);
  const landed=(await read()).combat;
  expect(landed.liveSnowballs).toBe(0);
  expect(landed.snowImpacts).toBe(1);
  await page.keyboard.down('q');await wheel.locator('[data-slot=hands]').click();await page.keyboard.up('q');
  await page.mouse.click(610,370);await advance(2);
  expect((await read()).combat.launches).toBe(3);
  await page.locator('#developer-menu').evaluate(menu=>{menu.open=true;});
  await page.getByRole('button',{name:'Stop scene'}).click();
  await expect(status).toHaveAttribute('data-state','stopped');
  await expect(wheel).toHaveCount(0);
  expect((await read()).gpuBytes).toBe(0);
  expect(errors).toEqual([]);
});
