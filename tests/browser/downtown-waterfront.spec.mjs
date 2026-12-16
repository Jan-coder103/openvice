import { test,expect } from '@playwright/test';

async function open(page,start,phase='day') {
  await page.setViewportSize({width:760,height:520});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.addInitScript(()=>{
    let time=0,id=0;
    const queue=new Map();
    window.requestAnimationFrame=cb=>{queue.set(++id,cb);return id;};
    window.cancelAnimationFrame=key=>queue.delete(key);
    window.stepWaterfront=(frames,codes)=>{
      for(const code of codes) window.dispatchEvent(new KeyboardEvent('keydown',{code,bubbles:true}));
      for(let f=0;f<frames;f++){
        time+=95;
        const batch=[...queue.values()];queue.clear();for(const cb of batch) cb(time);
      }
      for(const code of codes) window.dispatchEvent(new KeyboardEvent('keyup',{code,bubbles:true}));
      return JSON.parse(document.querySelector('#scene-diagnostics').textContent);
    };
  });
  await page.goto('/?inspect=1&backend=webgl2&quality=balanced&start='+start+'&time='+phase);
  const status=page.locator('#scene-status');
  await expect(status).toHaveAttribute('data-state',/^(running|failed)$/,{timeout:35000});
  if(await status.getAttribute('data-state')==='failed')
    test.skip(!await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2'))),'WebGL 2 unavailable');
  await expect(status).toHaveAttribute('data-state','running');
  await page.locator('#developer-menu').evaluate(menu=>{menu.open=false;});
  const step=(n=1,codes=[])=>page.evaluate(([n,c])=>window.stepWaterfront(n,c),[n,codes]);
  await expect.poll(async()=> (await step(4)).streaming.waitingForCollision,{timeout:30000}).toBe(false);
  return {step,errors};
}

test('F107 walk from the civic square through the park to the water',async({page})=>{
  test.setTimeout(215_000);
  const {step,errors}=await open(page,'civic-square');
  let s=await step();
  const by=(d)=>d.player.pose.position.z;
  expect(by(s)).toBeLessThan(-124);
  // The park and square have center bollards; take the pedestrian gap.
  s=await step(2,['KeyD']);
  expect(s.player.pose.position.x).toBeGreaterThan(1184.5);
  expect(s.player.pose.position.x).toBeLessThan(1185.04);
  for(const z of [-112,-62,-51,35,92,119]){
    for(let i=0;i<38&&by(s)<z;i++) s=await step(12,['KeyS','ShiftLeft']);
    expect(by(s), 'progress to '+z).toBeGreaterThanOrEqual(z);
    expect(s.player.locomotion).not.toBe('swimming');
  }
  expect(s.player.groundSurface).toBe('wood');
  expect(s.player.pose.position.y).toBeGreaterThan(.8);
  expect(s.streaming.resident).toBeLessThanOrEqual(64);
  expect(errors).toEqual([]);
});

test('F107 lookout rail stops a runner, and the pier is reversible at dusk',async({page})=>{
  test.setTimeout(140_000);
  const {step,errors}=await open(page,'sunset-lookout','dusk');
  const start=(await step()).player.pose.position;
  expect(start.z).toBeGreaterThan(120);
  let s=await step(39,['KeyS','ShiftLeft']);
  expect(s.player.pose.position.z).toBeGreaterThan(126.9);
  expect(s.player.pose.position.z).toBeLessThan(128.15);
  expect(s.player.groundSurface).toBe('wood');
  expect(s.player.locomotion).not.toBe('swimming');
  for(let i=0;i<24&&s.player.pose.position.z>93;i++)s=await step(9,['KeyW','ShiftLeft']);
  expect(s.player.pose.position.z).toBeLessThan(93);
  expect(s.player.groundSurface).toBe('concrete');
  expect(errors).toEqual([]);
});
