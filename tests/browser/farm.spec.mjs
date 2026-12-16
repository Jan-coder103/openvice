import { test,expect } from '@playwright/test';

test('F109 the farm track leads through the gate into the yard',async({page})=>{
  test.setTimeout(155_000);
  await page.setViewportSize({width:950,height:650});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.addInitScript(()=>{
    let time=0,id=0;
    const queue=new Map();
    window.requestAnimationFrame=cb=>{queue.set(++id,cb);return id;};
    window.cancelAnimationFrame=key=>queue.delete(key);
    window.stepFarm=(frames,codes)=>{
      for(const code of codes) window.dispatchEvent(new KeyboardEvent('keydown',{code,bubbles:true}));
      for(let f=0;f<frames;f++){
        time+=95;
        const batch=[...queue.values()];queue.clear();for(const cb of batch) cb(time);
      }
      for(const code of codes) window.dispatchEvent(new KeyboardEvent('keyup',{code,bubbles:true}));
      return JSON.parse(document.querySelector('#scene-diagnostics').textContent);
    };
  });
  await page.goto('/?inspect=1&backend=webgl2&quality=balanced&start=farm&time=day');
  const status=page.locator('#scene-status');
  await expect(status).toHaveAttribute('data-state',/^(running|failed)$/,{timeout:35000});
  if(await status.getAttribute('data-state')==='failed')
    test.skip(!await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2'))),'WebGL 2 unavailable');
  await expect(status).toHaveAttribute('data-state','running');
  const step=(n=1,codes=[])=>page.evaluate(([n,c])=>window.stepFarm(n,c),[n,codes]);
  await expect.poll(async()=> (await step(4)).streaming.waitingForCollision,{timeout:30000}).toBe(false);
  let s=await step();
  expect(s.player.pose.position.z).toBeGreaterThan(-255);
  // Walk north up the dirt track, through the gate, into the yard.
  for(let i=0;i<60&&s.player.pose.position.z>-268;i++)
    s=await step(10,['KeyW']);
  expect(s.player.pose.position.z).toBeLessThan(-266);
  expect(['grass','dirt']).toContain(s.player.groundSurface);
  expect(errors).toEqual([]);
});
