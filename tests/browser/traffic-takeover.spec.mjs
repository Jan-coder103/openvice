import { test, expect } from '@playwright/test';

test('F051 pulls the driver out, reuses the same body, and drives, exits and reenters',async({page},info)=>{
  test.setTimeout(90_000);
  await page.setViewportSize({width:840,height:600});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.addInitScript(()=>{
    const frames=new Map();let id=0,t=0;
    window.requestAnimationFrame=cb=>{frames.set(++id,cb);return id;};
    window.cancelAnimationFrame=key=>frames.delete(key);
    window.stepTakeover=(count,keys)=>{
      for(const code of keys)window.dispatchEvent(new KeyboardEvent('keydown',{code,bubbles:true}));
      for(let f=0;f<count;f++){
        t+=50; const pending=[...frames.values()];frames.clear();
        for(const cb of pending)cb(t);
      }
      for(const code of keys)window.dispatchEvent(new KeyboardEvent('keyup',{code,bubbles:true}));
    };
  });
  const advance=(n=1,keys=[])=>page.evaluate(([n,keys])=>window.stepTakeover(n,keys),[n,keys]);
  const read=()=>page.locator('#scene-diagnostics').evaluate(out=>JSON.parse(out.textContent));
  await page.goto('/?inspect=1&start=takeover&backend=webgl2&quality=balanced');
  const status=page.locator('#scene-status');
  await expect(status).toHaveAttribute('data-state',/^(running|failed)$/,{timeout:20000});
  if(await status.getAttribute('data-state')==='failed'){
    test.skip(!await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2'))),'WebGL 2 unavailable.');
  }
  await expect(status).toHaveAttribute('data-state','running');
  await expect.poll(async()=>{await advance(3);return (await read()).traffic.live.length;},{timeout:35000}).toBe(1);
  const initial=await read(), car=initial.traffic.live[0];
  await expect(page.locator('#vehicle-hint')).toContainText('Take over vehicle');
  await advance(2,['KeyE']);
  const mount=await read(), driver=mount.residents.live.find(r=>r.driver);
  expect(mount.interaction.mounted).toBe(car.id);
  expect(mount.traffic.transferred).toBe(1);
  expect(mount.traffic.live).toHaveLength(0);
  expect(mount.adopted).toEqual([{id:car.id,body:car.bodyId}]);
  expect(mount.parked.find(v=>v.id===car.id).occupants).toEqual({driver:'player'});
  expect(mount.physics.characters).toBe(0);
  expect(driver).toMatchObject({solid:true,pulling:true,reaction:{stage:'fall'}});
  await advance(9);
  const down=(await read()).residents.live.find(r=>r.driver);
  expect(down.pulling).toBe(false);
  expect(down.reaction).toMatchObject({stage:'fall'});
  const draw=await page.getByLabel('Main world view').screenshot();
  await info.attach('driver-falling',{body:draw,contentType:'image/png'});
  await advance(12);
  expect((await read()).residents.live.find(r=>r.driver).reaction?.stage).toBe('get-up');
  await advance(16);
  const running=(await read()).residents.live.find(r=>r.driver);
  expect(running.motion).toBe('run');
  expect(Math.hypot(running.x-down.x,running.z-down.z)).toBeGreaterThan(.6);
  await advance(16,['KeyW']);
  const moving=(await read()).driving.find(v=>v.id===car.id);
  expect(Math.hypot(moving.vx,moving.vz)).toBeGreaterThan(1);
  expect(Math.hypot(moving.pose.position.x-car.pose.position.x,moving.pose.position.z-car.pose.position.z)).toBeGreaterThan(.4);
  // Stop before opening E interaction, without overshooting into reverse.
  for(let n=0;n<40;n++){
    const current=(await read()).driving.find(v=>v.id===car.id);
    if(Math.hypot(current.vx,current.vz)<.6)break;
    await advance(1,['KeyS']);
  }
  await advance(4,['KeyE']);
  const exited=await read();
  expect(exited.interaction.mounted).toBeNull();
  expect(exited.physics.characters).toBe(1);
  expect(exited.parked.find(v=>v.id===car.id).occupants).toEqual({});
  await advance(4,['KeyE']);
  const reentered=await read();
  expect(reentered.interaction.mounted).toBe(car.id);
  expect(reentered.traffic.transferred).toBe(1);
  await page.getByRole('button',{name:'Stop scene'}).click();
  await expect(status).toHaveAttribute('data-state','stopped');
  const stopped=await read();
  expect(stopped.adopted).toHaveLength(0);
  expect(stopped.physics.colliders).toBe(0);
  expect(stopped.residents.live).toHaveLength(0);
  expect(errors).toEqual([]);
});
