import { test,expect } from '@playwright/test';

async function open(page,start,phase='day') {
  await page.setViewportSize({width:950,height:650});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.addInitScript(()=>{
    let time=0,id=0;
    const queue=new Map();
    window.requestAnimationFrame=cb=>{queue.set(++id,cb);return id;};
    window.cancelAnimationFrame=key=>queue.delete(key);
    window.stepSkyline=(frames,codes)=>{
      for(const code of codes) window.dispatchEvent(new KeyboardEvent('keydown',{code,bubbles:true}));
      for(let f=0;f<frames;f++){
        time+=95;
        const batch=[...queue.values()];queue.clear();for(const cb of batch) cb(time);
      }
      for(const code of codes) window.dispatchEvent(new KeyboardEvent('keyup',{code,bubbles:true}));
      return JSON.parse(document.querySelector('#scene-diagnostics').textContent);
    };
  });
  await page.goto('/?inspect=1&backend=webgl2&quality=balanced&start='+start+'&time='+phase);
  const status=page.locator('#scene-status');
  await expect(status).toHaveAttribute('data-state',/^(running|failed)$/,{timeout:35000});
  if(await status.getAttribute('data-state')==='failed')
    test.skip(!await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2'))),'WebGL 2 unavailable');
  await expect(status).toHaveAttribute('data-state','running');
  const step=(n=1,codes=[])=>page.evaluate(([n,c])=>window.stepSkyline(n,c),[n,codes]);
  await expect.poll(async()=> (await step(4)).streaming.waitingForCollision,{timeout:30000}).toBe(false);
  return {step,errors};
}

test('F103 the sidewalk leads beneath the Marlin arcade and the storefront stays solid',async({page})=>{
  test.setTimeout(155_000);
  const {step,errors}=await open(page,'skyline');
  let s=await step();
  expect(s.player.groundSurface).toBe('concrete');
  await expect.poll(async()=>(await step(2)).skylineCrownHidden).toBe(false);
  let p=s.player.pose.position;
  expect(p.z).toBeGreaterThan(-194);
  for(let i=0;i<30&&p.z>-200.8;i++){
    s=await step(10,['KeyW']);
    p=s.player.pose.position;
  }
  expect(p.z).toBeLessThan(-200.8);
  expect(p.y).toBeGreaterThan(0);
  s=await step(70,['KeyW']);
  expect(s.player.pose.position.z).toBeGreaterThan(-202.05);
  expect(s.player.pose.position.z).toBeLessThan(-201.3);
  const x=s.player.pose.position.x;
  s=await step(12,['KeyD']);
  expect(s.player.pose.position.x).toBeGreaterThan(x+1.5);
  expect(s.skylineCrownHidden).toBe(false);
  expect(s.streaming.resident).toBeLessThanOrEqual(64);
  expect(errors).toEqual([]);
});

test('F103 the rear view cuts away only the crown and restores it when the sight line clears',async({page})=>{
  test.setTimeout(155_000);
  const {step,errors}=await open(page,'skyline-rear','dusk');
  await expect.poll(async()=>(await step(4)).skylineCrownHidden,{timeout:30000}).toBe(true);
  let s=await step();
  expect(s.lighting.phase).toBe('dusk');
  expect(s.player.pose.position.z).toBeCloseTo(-234,1);
  for(let i=0;i<28 && s.skylineCrownHidden;i++)s=await step(10,['KeyD']);
  expect(s.skylineCrownHidden).toBe(false);
  expect(s.player.pose.position.x).toBeGreaterThan(1192);
  expect(s.player.pose.position.y).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});
