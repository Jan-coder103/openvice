import { expect,test } from '@playwright/test';

test('F122 visits the North Ridge Wind Farm and observes turning rotors and night beacons', async({page})=>{
  test.setTimeout(95000);
  await page.setViewportSize({width:1320,height:840});
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  await page.addInitScript(()=>{
    let time=0,id=0;
    const pending=new Map();
    window.requestAnimationFrame=cb=>{pending.set(++id,cb);return id;};
    window.cancelAnimationFrame=key=>pending.delete(key);
    window.stepWindFarm=frames=>{
      for(let f=0;f<frames;f++){
        time+=95;
        const batch=[...pending.values()];
        pending.clear();
        for(const cb of batch) cb(time);
      }
    };
  });
  const tick=n=>page.evaluate(n=>window.stepWindFarm(n),n);
  const read=()=>page.locator('#scene-diagnostics').evaluate(out=>JSON.parse(out.textContent));
  async function visit(time) {
    await page.goto('/?inspect=1&start=wind-farm&backend=webgl2&quality=balanced&time='+time);
    const status=page.locator('#scene-status');
    await expect(status).toHaveAttribute('data-state',/^(running|failed)$/,{timeout:25000});
    if(await status.getAttribute('data-state')==='failed')
      test.skip(!await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2'))),'WebGL 2 unavailable.');
    await expect(status).toHaveAttribute('data-state','running');
    await page.locator('#developer-menu').evaluate(menu=>{menu.open=false;});
    for(let i=0;i<6;i++)await tick(1);
  }
  await visit('day');
  const start=await read();
  expect(start.windFarm.turbines).toBe(6);
  expect(start.windFarm.visible).toBe(true);
  expect(start.windFarm.beacon).toBe(0);
  await tick(20);
  const turned=await read();
  expect(turned.windFarm.angles[0]).toBeGreaterThan(start.windFarm.angles[0]);
  await visit('night');
  await tick(12);
  const night=await read();
  expect(night.windFarm.visible).toBe(true);
  expect(night.windFarm.beacon).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});
