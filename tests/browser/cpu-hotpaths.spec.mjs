import { test, expect } from '@playwright/test';

test('F013 shared camera bounds and narrow actor feeds preserve live Downtown driving', async ({page})=>{
  test.setTimeout(155_000);
  await page.setViewportSize({width:480,height:320});
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.addInitScript(()=>{
    let next=0,time=0;const pending=new Map();
    window.requestAnimationFrame=cb=>{pending.set(++next,cb);return next};
    window.cancelAnimationFrame=key=>pending.delete(key);
    window.hotPathFrames=(frames,codes)=>{
      for(const code of codes)window.dispatchEvent(new KeyboardEvent('keydown',{code,bubbles:true}));
      for(let i=0;i<frames;i++){time+=1000/30;const callbacks=[...pending.values()];pending.clear();for(const cb of callbacks)cb(time);}
      for(const code of codes)window.dispatchEvent(new KeyboardEvent('keyup',{code,bubbles:true}));
      return JSON.parse(document.querySelector('#scene-diagnostics').textContent);
    };
  });
  await page.goto('/?inspect=1&backend=webgl2&tile-prep=sync&time=day&material-preparation=variants&start=downtown-drive&camera=calibrated&routines=1&signals=1&quality=high&weather=drying');
  await expect(page.locator('#scene-status')).toHaveAttribute('data-state','running',{timeout:45_000});
  const step=(n,...codes)=>page.evaluate(([n,codes])=>window.hotPathFrames(n,codes),[n,codes]);
  let s=await step(20);expect(s.streaming.waitingForCollision).toBe(false);
  s=await step(2,'KeyE');expect(s.interaction.mounted).toBe('downtown:preview');
  const start=s.player.pose.position;
  for(let i=0;i<12;i++)s=await step(10,'KeyW');
  for(let i=0;i<3;i++)s=await step(8,'KeyW','KeyD');
  for(let i=0;i<8;i++)s=await step(5,'KeyS');
  expect(s.player.pose.position.x).toBeGreaterThan(start.x+35);
  expect(s.traffic.live.length).toBeGreaterThan(0);
  expect(s.residents.live.length).toBeGreaterThan(0);
  expect(s.groundTrackCounts.tyresSpawned).toBeGreaterThan(0);
  expect(s.groundBoundsQueries.cacheHits).toBeGreaterThan(0);
  expect(s.groundBoundsQueries.calculations).toBeLessThan(s.groundBoundsQueries.reads);
  expect(s.vehicleDamage.worn).toEqual([]);
  expect(s.vehicleDamageWork.payloads).toBe(0);
  expect(s.streaming.waitingForCollision).toBe(false);
  await page.getByRole('button',{name:'Stop scene'}).evaluate(button=>button.click());
  await expect(page.locator('#scene-status')).toHaveAttribute('data-state','stopped');
  const stopped=await page.locator('#scene-diagnostics').evaluate(out=>JSON.parse(out.textContent));
  expect(stopped.physics.colliders).toBe(0);
  expect(errors).toEqual([]);
});
