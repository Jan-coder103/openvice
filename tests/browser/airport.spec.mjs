import { expect,test } from '@playwright/test';

test('F086 visits Palm Field, finds the parked plane and lights the field at night', async({page})=>{
  test.setTimeout(95000);
  await page.setViewportSize({width:1320,height:840});
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  await page.addInitScript(()=>{
    let time=0,id=0;
    const pending=new Map();
    window.requestAnimationFrame=cb=>{pending.set(++id,cb);return id;};
    window.cancelAnimationFrame=key=>pending.delete(key);
    window.stepAirport=(frames,codes)=>{
      for(const code of codes) window.dispatchEvent(new KeyboardEvent('keydown',{code,bubbles:true}));
      for(let f=0;f<frames;f++){
        time+=95;
        const batch=[...pending.values()];
        pending.clear();
        for(const cb of batch) cb(time);
      }
      for(const code of codes) window.dispatchEvent(new KeyboardEvent('keyup',{code,bubbles:true}));
    };
  });
  const tick=(n,codes=[])=>page.evaluate(([n,codes])=>window.stepAirport(n,codes),[n,codes]);
  const read=()=>page.locator('#scene-diagnostics').evaluate(out=>JSON.parse(out.textContent));
  async function visit(time) {
    await page.goto('/?inspect=1&start=airport&backend=webgl2&quality=balanced&time='+time);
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
  expect(start.airport.present).toBe(true);
  expect(start.airport.parkedPlane).toBe('airport:parked-plane');
  expect(start.airportLights.visible).toBe(false);
  // Walk north through the pedestrian gate onto the apron.
  await tick(40,['KeyW']);
  const inside=await read();
  expect(inside.player.pose.position.z).toBeLessThan(start.player.pose.position.z-3);
  if(process.env.OPENVICE_AIRPORT_SCREENSHOTS)
    await page.screenshot({path:process.env.OPENVICE_AIRPORT_SCREENSHOTS+'/Flughafen-Tag.png'});
  await visit('night');
  const night=await read();
  expect(night.airportLights.visible).toBe(true);
  expect(night.airportLights.edgeLights).toBe(30);
  await tick(9);
  const after=await read();
  expect(after.airportLights.beacon).not.toBe(night.airportLights.beacon);
  if(process.env.OPENVICE_AIRPORT_SCREENSHOTS)
    await page.screenshot({path:process.env.OPENVICE_AIRPORT_SCREENSHOTS+'/Flughafen-Nacht.png'});
  expect(errors).toEqual([]);
});
