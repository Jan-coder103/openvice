import { expect,test } from '@playwright/test';

test('F124 visits the coast guard station, trespass raises wanted', async({page})=>{
  test.setTimeout(95000);
  await page.setViewportSize({width:1320,height:840});
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  await page.addInitScript(()=>{
    let time=0,id=0;
    const pending=new Map();
    window.requestAnimationFrame=cb=>{pending.set(++id,cb);return id;};
    window.cancelAnimationFrame=key=>pending.delete(key);
    window.stepCoastGuard=frames=>{
      for(let f=0;f<frames;f++){
        time+=95;
        const batch=[...pending.values()];
        pending.clear();
        for(const cb of batch) cb(time);
      }
    };
  });
  const tick=n=>page.evaluate(n=>window.stepCoastGuard(n),n);
  const read=()=>page.locator('#scene-diagnostics').evaluate(out=>JSON.parse(out.textContent));
  await page.goto('/?inspect=1&start=coast-guard&backend=webgl2&quality=balanced&time=day');
  const status=page.locator('#scene-status');
  await expect(status).toHaveAttribute('data-state',/^(running|failed)$/,{timeout:25000});
  if(await status.getAttribute('data-state')==='failed')
    test.skip(!await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2'))),'WebGL 2 unavailable.');
  await expect(status).toHaveAttribute('data-state','running');
  await page.locator('#developer-menu').evaluate(menu=>{menu.open=false;});
  for(let i=0;i<8;i++)await tick(1);
  const start=await read();
  expect(start.coastGuard.visible).toBe(true);
  expect(start.coastGuardStation.inside).toBe(false);
  expect(start.wanted.stars).toBe(0);
  // Walk north through the south gate into the restricted grounds.
  await page.keyboard.down('w');
  await tick(30);
  await page.keyboard.up('w');
  const inside=await read();
  expect(inside.coastGuardStation.inside).toBe(true);
  expect(inside.wanted.stars).toBe(1);
  expect(inside.wanted.reason).toBe('trespass');
  expect(errors).toEqual([]);
});
