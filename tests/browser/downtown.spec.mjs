import { test,expect } from '@playwright/test';

async function open(page,start) {
  await page.setViewportSize({width:900,height:620});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.addInitScript(()=>{
    let time=0,id=0;
    const queue=new Map();
    window.requestAnimationFrame=cb=>{queue.set(++id,cb);return id;};
    window.cancelAnimationFrame=key=>queue.delete(key);
    window.stepDowntown=(frames,codes)=>{
      for(const code of codes) window.dispatchEvent(new KeyboardEvent('keydown',{code,bubbles:true}));
      for(let f=0;f<frames;f++){
        time+=95;
        const batch=[...queue.values()];
        queue.clear();
        for(const cb of batch) cb(time);
      }
      for(const code of codes) window.dispatchEvent(new KeyboardEvent('keyup',{code,bubbles:true}));
      return JSON.parse(document.querySelector('#scene-diagnostics').textContent);
    };
  });
  await page.goto('/?inspect=1&backend=webgl2&quality=balanced&time=day&start='+start);
  const status=page.locator('#scene-status');
  await expect(status).toHaveAttribute('data-state',/^(running|failed)$/,{timeout:35000});
  if(await status.getAttribute('data-state')==='failed')
    test.skip(!await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2'))),'WebGL 2 unavailable');
  await expect(status).toHaveAttribute('data-state','running');
  const step=(n=1,codes=[])=>page.evaluate(([n,c])=>window.stepDowntown(n,c),[n,codes]);
  await expect.poll(async()=> (await step(4)).streaming.waitingForCollision,{timeout:30_000}).toBe(false);
  return {step,errors};
}
test('F102 crossing from one boulevard sidewalk to the next stays supported',async({page})=>{
  test.setTimeout(155_000);
  const {step,errors}=await open(page,'downtown-crossing');
  const start=(await step()).player.pose.position;
  expect(start.x).toBeCloseTo(1212.3,1);
  let p=start;
  for(let i=0;i<24&&p.z>start.z-28;i++){
    const s=await step(12,['KeyW']);
    p=s.player.pose.position;
    expect(p.y).toBeGreaterThan(0);
    expect(s.streaming.resident).toBeLessThanOrEqual(64);
  }
  expect(p.z).toBeLessThan(start.z-28);
  expect(Math.abs(p.x-start.x)).toBeLessThan(.5);
  expect(errors).toEqual([]);
});
test('F102 a boarded car crosses the downtown junction on the original spine',async({page})=>{
  test.setTimeout(155_000);
  const {step,errors}=await open(page,'downtown-drive');
  await page.keyboard.press('KeyE');
  expect((await step(4)).interaction.mounted).toBe('downtown:preview');
  let x=0;
  for(let i=0;i<42&&x<1218;i++){
    const s=await step(9,['KeyW']),p=s.player.pose.position;
    expect(p.y).toBeGreaterThan(-.2);
    expect(p.z).toBeGreaterThan(-189);
    expect(p.z).toBeLessThan(-169);
    x=p.x;
  }
  expect(x).toBeGreaterThanOrEqual(1218);
  expect(errors).toEqual([]);
});
test('F102 a downtown signal stops and releases the same physical traffic car',async({page})=>{
  test.setTimeout(155_000);
  const {step,errors}=await open(page,'downtown-signals');
  const key='downtown-cross:1206/boulevard';
  let s=await step(45),car=s.traffic.live.find(c=>c.lane==='boulevard:east:0');
  expect(s.traffic.spawned).toBe(2);
  expect(s.traffic.signals.find(h=>h.id===key).main).toBe('red');
  expect(car.signal).toBe('red');
  expect(Math.hypot(car.vx,car.vz)).toBeLessThan(.16);
  const redProgress=car.progress,id=car.id,bodyId=car.bodyId;
  const nearby=s.signalArt.heads.filter(h=>h.id.includes(key));
  // A far corner can still be outside renderer/tile relevance. The pure
  // layout test verifies all four authored heads; inspect the local ones here.
  expect(nearby.length).toBeGreaterThanOrEqual(3);
  const mainHeads=nearby.filter(h=>h.id.includes('/main'));
  expect(mainHeads).toHaveLength(2);
  expect(mainHeads.every(h=>h.color==='red')).toBe(true);
  expect(nearby.some(h=>h.id.includes('/side')&&h.color==='green')).toBe(true);
  let released=false;
  for(let i=0;i<28;i++){
    s=await step(10);car=s.traffic.live.find(c=>c.id===id);
    const phase=s.traffic.signals.find(h=>h.id===key);
    expect(phase.main==='green'&&phase.side==='green').toBe(false);
    if(car?.progress>redProgress+12){expect(car.bodyId).toBe(bodyId);released=true;break;}
  }
  expect(released).toBe(true);
  expect(s.traffic.live.length).toBeLessThanOrEqual(6);
  expect(errors).toEqual([]);
});
