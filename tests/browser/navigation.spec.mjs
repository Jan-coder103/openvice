import {test, expect} from '@playwright/test';

test('ambient traffic chooses a junction connection while driving on the authored island',async({page})=>{
  test.setTimeout(150000);
  await page.setViewportSize({width:720,height:480});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.addInitScript(()=>{
    let time=0,id=0;const frames=new Map();
    window.requestAnimationFrame=cb=>{frames.set(++id,cb);return id;};
    window.cancelAnimationFrame=key=>frames.delete(key);
    window.stepNavigation=n=>{
      for(let i=0;i<n;i++){time+=125;const work=[...frames.values()];frames.clear();for(const cb of work)cb(time);}
    };
  });
  await page.goto('/?inspect=1&start=crossing&routines=1&signals=1&time=day&quality=low&backend=webgl2');
  const status=page.locator('#scene-status');
  await expect(status).toHaveAttribute('data-state',/^(running|failed)$/,{timeout:35000});
  if(await status.getAttribute('data-state')==='failed')
    test.skip(!await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2'))),'WebGL 2 unavailable');
  await expect(status).toHaveAttribute('data-state','running');
  const read=()=>page.locator('#scene-diagnostics').evaluate(out=>JSON.parse(out.textContent));
  const seen=new Map();
  let changed=false, peak=0;
  for(let i=0;i<160;i++){
    await page.evaluate(()=>window.stepNavigation(3));
    const s=await read();
    expect(s.traffic.live.length).toBeLessThanOrEqual(10);
    expect(s.streaming.peakResident).toBeLessThanOrEqual(16);
    peak=Math.max(peak,s.traffic.live.length);
    for(const car of s.traffic.live){
      if(!car.navigation)continue;
      const previous=seen.get(car.id);
      if(previous){
        expect(car.bodyId).toBe(previous.bodyId);
        if(car.lane!==previous.lane&&car.navigation.travelled>previous.navigation.travelled)changed=true;
      }
      seen.set(car.id,car);
    }
    if(changed&&peak>=4)break;
  }
  expect(peak).toBeGreaterThanOrEqual(4);
  expect(changed).toBe(true);
  expect(errors).toEqual([]);
});
