import { expect,test } from '@playwright/test';

test('F127 visits Palm Ridge summit deck above the switchback hill', async({page})=>{
  test.setTimeout(95000);
  await page.setViewportSize({width:1320,height:840});
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  await page.addInitScript(()=>{
    let time=0,id=0;
    const pending=new Map();
    window.requestAnimationFrame=cb=>{pending.set(++id,cb);return id;};
    window.cancelAnimationFrame=key=>pending.delete(key);
    window.stepPalmRidge=frames=>{
      for(let f=0;f<frames;f++){
        time+=95;
        const batch=[...pending.values()];
        pending.clear();
        for(const cb of batch) cb(time);
      }
    };
  });
  const tick=n=>page.evaluate(n=>window.stepPalmRidge(n),n);
  const read=()=>page.locator('#scene-diagnostics').evaluate(out=>JSON.parse(out.textContent));
  await page.goto('/?inspect=1&start=palm-ridge-summit&backend=webgl2&quality=balanced&time=day');
  const status=page.locator('#scene-status');
  await expect(status).toHaveAttribute('data-state',/^(running|failed)$/,{timeout:25000});
  if(await status.getAttribute('data-state')==='failed')
    test.skip(!await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2'))),'WebGL 2 unavailable.');
  await expect(status).toHaveAttribute('data-state','running');
  await page.locator('#developer-menu').evaluate(menu=>{menu.open=false;});
  for(let i=0;i<8;i++)await tick(1);
  const start=await read();
  expect(start.palmRidge.summitY).toBe(18);
  expect(start.palmRidge.onHill).toBe(true);
  expect(start.palmRidge.groundY).toBe(18);
  expect(start.player.pose.position.y).toBeGreaterThan(18);
  expect(errors).toEqual([]);
});
