import { test,expect } from '@playwright/test';

async function open(page,start,phase='day') {
  await page.setViewportSize({width:950,height:650});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.addInitScript(()=>{
    let time=0,id=0;
    const queue=new Map();
    window.requestAnimationFrame=cb=>{queue.set(++id,cb);return id;};
    window.cancelAnimationFrame=key=>queue.delete(key);
    window.stepCivic=(frames,codes)=>{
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
  const step=(n=1,codes=[])=>page.evaluate(([n,c])=>window.stepCivic(n,c),[n,codes]);
  await expect.poll(async()=> (await step(4)).streaming.waitingForCollision,{timeout:30000}).toBe(false);
  return {step,errors};
}

test('F104 the south entrance leads across the plaza to the solid fountain',async({page})=>{
  test.setTimeout(155_000);
  const {step,errors}=await open(page,'civic-square');
  let s=await step();
  expect(s.player.groundSurface).toBe('concrete');
  expect(s.player.pose.position.z).toBeGreaterThan(-130);
  // Walk north across the plaza; the basin rim stops the player.
  for(let i=0;i<40&&s.player.pose.position.z>-141.5;i++)
    s=await step(10,['KeyW']);
  expect(s.player.pose.position.z).toBeLessThan(-140.5);
  s=await step(70,['KeyW']);
  expect(s.player.pose.position.z).toBeGreaterThan(-141.6);
  expect(s.player.pose.position.y).toBeGreaterThan(0);
  // Sidestepping around the basin stays on the plaza paving.
  const x=s.player.pose.position.x;
  s=await step(14,['KeyD']);
  expect(s.player.pose.position.x).toBeGreaterThan(x+1.5);
  expect(s.player.groundSurface).toBe('concrete');
  expect(s.streaming.resident).toBeLessThanOrEqual(64);
  expect(errors).toEqual([]);
});

test('F104 the pocket park shortcut walks through to the south entrance',async({page})=>{
  test.setTimeout(155_000);
  const {step,errors}=await open(page,'pocket-park');
  let s=await step();
  expect(s.player.groundSurface).toBe('concrete');
  expect(s.player.pose.position.z).toBeLessThan(-104);
  // Walk south through the park; the entrance bollards stop the player
  // before the south-outer avenue carriageway.
  for(let i=0;i<60&&s.player.pose.position.z<-67;i++)
    s=await step(10,['KeyS']);
  expect(s.player.pose.position.z).toBeGreaterThan(-68);
  s=await step(70,['KeyS']);
  expect(s.player.pose.position.z).toBeLessThan(-63.5);
  expect(s.player.pose.position.y).toBeGreaterThan(0);
  expect(s.streaming.resident).toBeLessThanOrEqual(64);
  expect(errors).toEqual([]);
});
