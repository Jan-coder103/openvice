import { test, expect } from '@playwright/test';

for (const [site, toward, insideZ] of [['city','KeyW',-266],['rural','KeyS',-122]]) {
  test(`F110 ${site} worksite streams its worker and the public approach stays passable`, async ({page})=>{
    test.setTimeout(155_000);
    await page.setViewportSize({width:1100,height:740});
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.addInitScript(()=>{
      let time=0,id=0;
      const queue=new Map();
      window.requestAnimationFrame=cb=>{queue.set(++id,cb);return id;};
      window.cancelAnimationFrame=key=>queue.delete(key);
      window.stepConstruction=(frames,codes)=>{
        for(const code of codes) window.dispatchEvent(new KeyboardEvent('keydown',{code,bubbles:true}));
        for(let f=0;f<frames;f++){
          time+=80;
          const batch=[...queue.values()];queue.clear();for(const cb of batch) cb(time);
        }
        for(const code of codes) window.dispatchEvent(new KeyboardEvent('keyup',{code,bubbles:true}));
        return JSON.parse(document.querySelector('#scene-diagnostics').textContent);
      };
    });
    await page.goto(`/?inspect=1&start=construction-${site}&backend=webgl2&quality=balanced&time=day`);
    const status=page.locator('#scene-status');
    await expect(status).toHaveAttribute('data-state','running',{timeout:35000});
    const step=(n=1,codes=[])=>page.evaluate(([n,c])=>window.stepConstruction(n,c),[n,codes]);
    await expect.poll(async()=> (await step(4)).streaming.waitingForCollision,{timeout:35000}).toBe(false);
    const worker=`construction-worker-${site}`;
    await expect.poll(async()=> (await step(4)).wildlife.art.models[worker],{timeout:35000}).toBe('ready');
    const before=await step(4);
    expect(before.wildlife.art.rigs.some(r=>r.id===worker)).toBe(true);
    let s=before;
    const inYard=z=>site==='city'?z<insideZ:z>insideZ;
    for(let i=0;i<60&&!inYard(s.player.pose.position.z);i++) s=await step(8,[toward]);
    expect(inYard(s.player.pose.position.z)).toBe(true);
    expect(['dirt','concrete']).toContain(s.player.groundSurface);
    // The west perimeter keeps a walking capsule inside, even after repeated steps.
    const wall=site==='city'?1172:923;
    for(let i=0;i<35&&s.player.pose.position.x>wall+1;i++) s=await step(7,['KeyA']);
    expect(s.player.pose.position.x).toBeGreaterThan(wall);
    expect(s.player.pose.position.x).toBeLessThan(wall+1.5);
    expect(errors).toEqual([]);

  });
}
