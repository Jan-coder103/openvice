import { test,expect } from '@playwright/test';
async function open(page,start,save=false) {
  await page.setViewportSize({width:1120,height:740});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.addInitScript(()=>{
    let time=0,id=0;
    const queue=new Map();
    window.requestAnimationFrame=cb=>{queue.set(++id,cb);return id;};
    window.cancelAnimationFrame=key=>queue.delete(key);
    window.stepParking=(frames,codes)=>{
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
  await page.goto('/?inspect=1&backend=webgl2&quality=balanced&time=day&start='+start+(save?'&save=1&missions=1':''));
  const status=page.locator('#scene-status');
  await expect(status).toHaveAttribute('data-state',/^(running|failed)$/,{timeout:35000});
  if(await status.getAttribute('data-state')==='failed')
    test.skip(!await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2'))),'WebGL 2 unavailable');
  await expect(status).toHaveAttribute('data-state','running');
  const step=(n=1,codes=[])=>page.evaluate(([n,c])=>window.stepParking(n,c),[n,codes]);
  await expect.poll(async()=> (await step(4)).streaming.waitingForCollision,{timeout:30_000}).toBe(false);
  return {step,errors};
}

test('F106 drive the real ramp, stop at the edge, and exit onto the upper deck',async({page})=>{
  test.setTimeout(155_000);
  const {step,errors}=await open(page,'parking-drive');
  await page.keyboard.press('KeyE');
  expect((await step(4)).interaction.mounted).toBe('parking:preview');
  let s=await step();
  for(let i=0;i<36&&s.player.pose.position.z<-75;i++) s=await step(8,['KeyW']);
  expect(s.player.pose.position.y).toBeGreaterThan(4);
  expect(s.player.pose.position.z).toBeGreaterThan(-78);
  s=await step(50,['KeyW']);
  expect(s.player.pose.position.z).toBeLessThan(-67);
  expect(s.player.pose.position.y).toBeGreaterThan(4);
  await page.keyboard.press('KeyE');
  s=await step(8);
  expect(s.interaction.mounted).toBeFalsy();
  expect(s.player.pose.position.y).toBeGreaterThan(4);
  expect(errors).toEqual([]);
});

test('F106 the separate foot ramp reaches the upper deck and keeps its pedestrians contained',async({page})=>{
  test.setTimeout(155_000);
  const {step,errors}=await open(page,'parking-walk');
  let s=await step();
  for(let i=0;i<60&&s.player.pose.position.z<-77;i++) s=await step(10,['KeyS']);
  expect(s.player.pose.position.y).toBeGreaterThan(4);
  expect(s.player.pose.position.z).toBeGreaterThan(-81);
  s=await step(48,['KeyA']);
  expect(s.player.pose.position.x).toBeGreaterThan(1214.8);
  expect(s.player.pose.position.y).toBeGreaterThan(4);
  expect(errors).toEqual([]);
});

test('F106 the lower floor stays at grade and resumes from a safe checkpoint',async({page})=>{
  test.setTimeout(155_000);
  const {step,errors}=await open(page,'parking-deck',true);
  let s=await step();
  expect(s.player.groundSurface).toBe('concrete');
  for(let i=0;i<55&&s.player.pose.position.z<-77;i++) s=await step(10,['KeyS']);
  expect(s.player.pose.position.z).toBeGreaterThan(-81);
  expect(s.player.pose.position.y).toBeLessThan(1.25);
  s=await step(85);
  const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('openvice.progress.inspection')));
  expect(saved.place.z).toBeGreaterThan(-81);
  const before=s.player.pose.position;
  await page.reload();
  await expect(page.locator('#scene-status')).toHaveAttribute('data-state','running',{timeout:35000});
  const after=(await step(8)).player.pose.position;
  expect(after.x).toBeCloseTo(before.x,1);
  expect(after.z).toBeCloseTo(before.z,1);
  expect(after.y).toBeLessThan(1.25);
  expect(errors).toEqual([]);
});
