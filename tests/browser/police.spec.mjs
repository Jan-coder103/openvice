import { test, expect } from '@playwright/test';

async function setup(page,start='') {
  await page.setViewportSize({width:840,height:600});
  const errors=[];
  page.on('pageerror', e=>errors.push(e.message));
  await page.addInitScript(()=>{
    const frames=new Map();let id=0,t=0;
    window.requestAnimationFrame=cb=>{frames.set(++id,cb);return id;};
    window.cancelAnimationFrame=key=>frames.delete(key);
    window.stepPolice=(count,keys,frameMs)=>{
      for(const code of keys)window.dispatchEvent(new KeyboardEvent('keydown',{code,bubbles:true}));
      for(let f=0;f<count;f++){
        t+=frameMs;
        const pending=[...frames.values()];frames.clear();
        for(const cb of pending)cb(t);
      }
      for(const code of keys)window.dispatchEvent(new KeyboardEvent('keyup',{code,bubbles:true}));
    };
  });
  const advance=(n=1,keys=[],ms=125)=>page.evaluate(([n,keys,ms])=>window.stepPolice(n,keys,ms),[n,keys,ms]);
  const read=()=>page.locator('#scene-diagnostics').evaluate(out=>JSON.parse(out.textContent));
  await page.goto('/?inspect=1&police=1&quality=low&backend=webgl2'+(start?'&start='+start:''));
  const status=page.locator('#scene-status');
  await expect(status).toHaveAttribute('data-state',/^(running|failed)$/,{timeout:20000});
  if(await status.getAttribute('data-state')==='failed')
    test.skip(!await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2'))),'WebGL 2 unavailable.');
  await expect(status).toHaveAttribute('data-state','running');
  await expect.poll(async()=>{await advance(2);return (await read()).physics.steps;},{timeout:20000}).toBeGreaterThan(15);
  await page.locator('#developer-menu').evaluate(menu=>{menu.open=false;});
  const pistol=async()=>{
    await page.keyboard.down('q');
    await page.locator('.combat-wheel [data-slot=pistol]').click();
    await page.keyboard.up('q');
  };
  const stop=async()=>{
    await page.locator('#developer-menu').evaluate(menu=>{menu.open=true;});
    await page.getByRole('button',{name:'Stop scene'}).click();
    await expect(status).toHaveAttribute('data-state','stopped');
    expect((await read()).physics.bodies).toBe(0);
    expect((await read()).gpuBytes).toBe(0);
    await expect(page.locator('.game-wanted')).toHaveCount(0);
    expect(errors).toEqual([]);
  };
  return {advance,read,pistol,stop};
}

test('F054 ten shots dispatch a real cruiser offscreen, it approaches and deploys a searching officer',async({page})=>{
  test.setTimeout(150_000);
  const {advance,read,pistol,stop}=await setup(page);
  await pistol();
  for(let i=0;i<10;i++){
    await page.mouse.click(660,310);
    await advance(2);
    const state=await read();
    expect(state.wanted.stars).toBe(i===9?1:0);
  }
  await expect(page.locator('.game-wanted')).toContainText('Dispatching');
  const first=(await read()).wanted;
  expect(first).toMatchObject({reason:'gunfire',stars:1,spawned:0,cruiser:null});
  await advance(130);
  expect((await read()).wanted.spawned).toBe(0);
  await expect.poll(async()=>{
    await advance(6);
    return (await read()).wanted.spawned;
  },{timeout:38000}).toBe(1);
  const spawned=(await read()).wanted;
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
  expect(distance(spawned.cruiser.position,first.incident)).toBeGreaterThan(24);
  await expect.poll(async()=>{
    await advance(8);
    const s=(await read()).wanted;
    return s.officer!==null && s.coneCount===2;
  },{timeout:45000}).toBe(true);
  const response=await read();
  expect(distance(response.wanted.cruiser.position,first.incident)).toBeLessThan(14);
  expect(response.scenery.models['police-cruiser-a2d25e']).toBe('ready');
  expect(response.wanted.stars).toBe(1);
  if(process.env.OPENVICE_CAPTURE)await page.screenshot({path:'/tmp/OpenVice-F054.png'});
  await advance(125,['KeyW','ShiftLeft']);
  await advance(45,['KeyA','ShiftLeft']);
  await expect.poll(async()=>{
    await advance(4);
    return (await read()).wanted.searching;
  },{timeout:25000}).toBe(true);
  await expect(page.locator('.game-wanted')).toContainText('Searching');
  await page.keyboard.press('m');
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByRole('dialog')).toContainText('Blue ring: last seen');
  await page.keyboard.press('m');
  await expect.poll(async()=>{
    await advance(15);
    return (await read()).wanted.stars;
  },{timeout:80000}).toBe(0);
  await expect(page.locator('.game-wanted')).toBeHidden();
  await stop();
});

test('F054 an actual pistol hit on a solid pedestrian raises two stars immediately',async({page})=>{
  test.setTimeout(65000);
  const {advance,read,pistol,stop}=await setup(page,'pedestrian-reactions');
  await expect.poll(async()=>{await advance(2);return (await read()).residents.live.length;}).toBe(1);
  await pistol();
  const state=await read(), npc=state.residents.live[0],player=state.player.pose.position;
  const dx=npc.x-player.x,dz=npc.z-player.z, l=Math.hypot(dx,dz);
  // North-up camera: the ground intersection of the middle of the canvas is the player target.
  await page.mouse.move(420+dx/l*48,300+dz/l*40);
  await page.mouse.down({button:'right'});
  for(const [x,z] of [[0,0],[0,9],[0,-9],[6,0],[-6,0],[0,16],[0,-16],[11,0],[-11,0]]){
    await page.mouse.click(420+dx/l*48+x,300+dz/l*40+z);
    await advance(2);
    if((await read()).wanted.stars===2)break;
  }
  await page.mouse.up({button:'right'});
  expect((await read()).combat.last).toMatchObject({blocked:true,npc:true});
  expect((await read()).wanted).toMatchObject({reason:'shot-npc',stars:2,spawned:0});
  await stop();
});

for (const start of ['helicopter','plane']) test(`F054 taking the ${start} raises one star only on the accepted entry`,async({page})=>{
  test.setTimeout(65000);
  const {advance,read,stop}=await setup(page,start);
  await expect.poll(async()=>{await advance(2);return (await read()).aircraft.length;}).toBeGreaterThan(0);
  expect((await read()).wanted.stars).toBe(0);
  await advance(2,['KeyE']);
  const initial=(await read()).wanted;
  expect(initial).toMatchObject({stars:1,reason:'aircraft-theft',spawned:0});
  await advance(6);
  await advance(2,['KeyE']);
  await advance(7);
  await advance(2,['KeyE']);
  expect((await read()).wanted.incident).toEqual(initial.incident);
  expect((await read()).wanted.dispatchSeconds).toBeLessThan(initial.dispatchSeconds);
  await stop();
});

for(const witness of [false,true])test(`F054 taking a parked car ${witness?'with':'without'} an adjacent witness`,async({page})=>{
  test.setTimeout(65000);
  const {advance,read,stop}=await setup(page,witness?'police-witness':'parking');
  await advance(5);
  await expect(page.locator('#vehicle-hint')).toContainText('Enter vehicle');
  if(witness)await expect.poll(async()=>{await advance(1);return (await read()).residents.live.length;}).toBe(1);
  await advance(2,['KeyE']);
  const s=await read();
  expect(s.interaction.mounted).toBe('parked:6');
  expect(s.wanted.stars).toBe(witness?1:0);
  expect(s.wanted.reason).toBe(witness?'witnessed-theft':null);
  await stop();
});
