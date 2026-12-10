import { test, expect } from '@playwright/test';

const read = page => page.locator('#scene-diagnostics').evaluate(out => JSON.parse(out.textContent));
const route='/?inspect=1&start=pedestrian-reactions&quality=balanced&backend=webgl2';
for(const sprint of [false,true]) test(`F050 ${sprint?'sprint knocks resident down before getting up and fleeing':'walking contact makes a solid resident walk away'}`,async({page},info)=>{
  test.setTimeout(75_000);
  await page.setViewportSize({width:800,height:600});
  if(sprint)await page.route('**/suburban-resident-a9db9c.glb',route=>route.abort());
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.addInitScript(()=>{
    const frames=new Map();let id=0,t=0;
    window.requestAnimationFrame=cb=>{frames.set(++id,cb);return id;};
    window.cancelAnimationFrame=key=>frames.delete(key);
    window.stepPedestrians=(count,keys)=>{
      for(const code of keys)window.dispatchEvent(new KeyboardEvent('keydown',{code,bubbles:true}));
      for(let f=0;f<count;f++){
        t+=50; const pending=[...frames.values()];frames.clear();
        for(const cb of pending)cb(t);
      }
      for(const code of keys)window.dispatchEvent(new KeyboardEvent('keyup',{code,bubbles:true}));
    };
  });
  const advance=(n=1,keys=[])=>page.evaluate(([n,keys])=>window.stepPedestrians(n,keys),[n,keys]);
  await page.goto(route);
  const scene=page.locator('#scene-status');
  await expect(scene).toHaveAttribute('data-state',/^(running|failed)$/,{timeout:20000});
  if(await scene.getAttribute('data-state')==='failed') {
    test.skip(!await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2'))),'WebGL 2 unavailable.');
  }
  await expect(scene).toHaveAttribute('data-state','running');
  await expect.poll(async()=>{
    await advance(3);const s=await read(page);
    return s.residents.live.length===1 && s.physics.steps>18 && (sprint?s.residents.art.state==='unavailable':s.residents.art.rigs===1);
  },{timeout:35000}).toBe(true);
  const start=await read(page), npc=start.residents.live[0], player=start.player.pose.position;
  expect(npc.solid).toBe(true);
  const dx=npc.x-player.x,dz=npc.z-player.z;
  const direction=Math.abs(dx)>Math.abs(dz)?dx>0?'KeyD':'KeyA':dz>0?'KeyS':'KeyW';
  const keys=sprint?[direction,'ShiftLeft']:[direction];
  let contact;
  for(let f=0;f<27;f++){
    await advance(1,keys);const s=await read(page), r=s.residents.live[0];
    if(sprint?r.reaction?.stage==='fall':r.motion==='walk'){
      contact=s;break;
    }
  }
  expect(contact,'walk/run meets the exact same solid NPC').toBeDefined();
  const after=contact.residents.live[0];
  expect(after.id).toBe(npc.id);
  if(sprint){
    await advance(10);
    expect((await read(page)).residents.live[0].reaction).toEqual({stage:'fall',progress:1});
    await info.attach('fallen-resident-fallback',{body:await page.getByLabel('Main world view').screenshot(),contentType:'image/png'});
    await advance(9);
    expect((await read(page)).residents.live[0].reaction?.stage).toBe('get-up');
    await advance(17);
    const running=(await read(page)).residents.live[0];
    expect(running.motion).toBe('run');
    expect(running.reaction).toBeUndefined();
    expect(Math.hypot(running.x-npc.x,running.z-npc.z)).toBeGreaterThan(.7);
  }else{
    expect(after.reaction).toBeUndefined();
    await advance(14);
    const walking=(await read(page)).residents.live[0];
    expect(walking.motion).toBe('walk');
    expect(Math.hypot(walking.x-npc.x,walking.z-npc.z)).toBeGreaterThan(.5);
  }
  await page.getByRole('button',{name:'Stop scene'}).click();
  await expect(scene).toHaveAttribute('data-state','stopped');
  expect((await read(page)).physics.bodies).toBe(0);
  expect((await read(page)).residents.live).toHaveLength(0);
  expect(errors).toEqual([]);
});
