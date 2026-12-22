import {test,expect} from '@playwright/test';

test('a real pickup passes a stationary player on the west bridge and continues without replacement',async({page})=>{
  test.setTimeout(150000);
  await page.setViewportSize({width:720,height:480});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.addInitScript(()=>{
    let time=0,id=0;const frames=new Map();
    window.requestAnimationFrame=cb=>{frames.set(++id,cb);return id;};
    window.cancelAnimationFrame=key=>frames.delete(key);
    window.stepReaction=n=>{
      for(let i=0;i<n;i++){time+=125;const work=[...frames.values()];frames.clear();for(const cb of work)cb(time);}
    };
  });
  await page.goto('/?inspect=1&start=traffic-reactions&time=day&quality=low&backend=webgl2');
  const status=page.locator('#scene-status');
  await expect(status).toHaveAttribute('data-state',/^(running|failed)$/,{timeout:35000});
  if(await status.getAttribute('data-state')==='failed')test.skip(!await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2'))),'WebGL 2 unavailable');
  await expect(status).toHaveAttribute('data-state','running');
  const read=()=>page.locator('#scene-diagnostics').evaluate(out=>JSON.parse(out.textContent));
  let id,initial,active=false,finished=false,maxWait=0,player;
  for(let i=0;i<180;i++){
    await page.evaluate(()=>window.stepReaction(3));
    const s=await read(), car=s.traffic.live[0];
    if(!car)continue;
    if(id===undefined){id=car.bodyId;initial=car.pose.position;player=s.player.pose.position;}
    expect(car.bodyId).toBe(id);
    expect(s.streaming.peakResident).toBeLessThanOrEqual(16);
    maxWait=Math.max(maxWait,car.reaction.blocked);
    if(car.reaction.kind==='bypass')active=true;
    if(active&&car.reaction.kind===null&&car.reaction.bypasses===1&&car.pose.position.x>player.x+5){
      expect(Math.hypot(s.player.pose.position.x-player.x,s.player.pose.position.z-player.z)).toBeLessThan(.5);
      expect(car.pose.position.x-initial.x).toBeGreaterThan(20);finished=true;break;
    }
  }
  expect(maxWait).toBeGreaterThan(4);
  expect(active).toBe(true);
  expect(finished).toBe(true);
  expect(errors).toEqual([]);
});
