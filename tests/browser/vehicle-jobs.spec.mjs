import { expect,test } from '@playwright/test';

async function setup(page){
  await page.setViewportSize({width:840,height:600});
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  await page.addInitScript(()=>{
    let time=0,id=0;
    const pending=new Map();
    window.requestAnimationFrame=cb=>{pending.set(++id,cb);return id;};
    window.cancelAnimationFrame=key=>pending.delete(key);
    window.stepDelivery=(count,keys,frameMs)=>{
      for(const code of keys)window.dispatchEvent(new KeyboardEvent('keydown',{code,bubbles:true}));
      for(let f=0;f<count;f++){
        time+=frameMs;
        const batch=[...pending.values()];pending.clear();
        for(const cb of batch)cb(time);
      }
      for(const code of keys)window.dispatchEvent(new KeyboardEvent('keyup',{code,bubbles:true}));
    };
  });
  const advance=(n=1,keys=[],ms=125)=>page.evaluate(([n,keys,ms])=>window.stepDelivery(n,keys,ms),[n,keys,ms]);
  const read=()=>page.locator('#scene-diagnostics').evaluate(out=>JSON.parse(out.textContent));
  await page.goto('/?inspect=1&start=vehicle-job&missions=1&quality=low&backend=webgl2');
  const status=page.locator('#scene-status');
  await expect(status).toHaveAttribute('data-state',/^(running|failed)$/,{timeout:20000});
  if(await status.getAttribute('data-state')==='failed')
    test.skip(!await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2'))),'WebGL 2 unavailable.');
  await expect(status).toHaveAttribute('data-state','running');
  await expect.poll(async()=>{await advance(2);return (await read()).physics.steps;},{timeout:20000}).toBeGreaterThan(15);
  await page.locator('#developer-menu').evaluate(menu=>{menu.open=false;});

  return {advance,read,status,errors};
}

test('F059 accept, cancel, drive and hand over two real vehicles for distinct payouts',async({page})=>{
  test.setTimeout(150000);
  const {advance,read,status,errors}=await setup(page);
  const cash=page.locator('#wallet-balance'), hud=page.locator('.game-delivery');
  const hint=page.locator('#vehicle-hint');
  await expect(cash).toHaveText('$0');
  await expect(hud).toHaveAttribute('data-stage','vehicle-offer');
  await expect(hint).toContainText('Accept vehicle job');
  await advance(1,['KeyE']);
  await expect(hud).toHaveAttribute('data-stage','vehicle-pickup');
  await page.getByRole('button',{name:'Cancel delivery'}).click();
  await advance(1);
  await expect(hud).toHaveAttribute('data-stage','vehicle-offer');
  await expect(cash).toHaveText('$0');
  async function walk(x,z){
    for(let i=0;i<50;i++){
      const p=(await read()).player.pose.position,dx=x-p.x,dz=z-p.z;
      const d=Math.hypot(dx,dz);
      if(d<.6)return;
      const keys=['ShiftLeft',Math.abs(dx)>Math.abs(dz)?dx>0?'KeyD':'KeyA':dz>0?'KeyS':'KeyW'];
      await advance(Math.min(5,Math.max(1,Math.floor(d*.8))),keys,80);
    }
    throw Error('Could not reach second job: '+JSON.stringify((await read()).player.pose.position));
  }
  async function deliver(id,dollars){
    await expect(hint).toContainText('Accept vehicle job');
    await advance(1,['KeyE']);
    const offer=(await read()).vehicleJobs.active;
    expect(offer.job.siteId).toBe(id);
    // Take the regular driver's seat from the frontage.
    const pre=(await read()).player.pose.position;
    if(id==='parked:6'&&pre.z<10.35)await advance(2,['KeyS'],70);
    if(id==='parked:7'&&pre.z<8.03)await advance(2,['KeyS'],70);
    await advance(1,['KeyE']);
    expect((await read()).interaction.mounted).toBe(id);
    await expect(hud).toHaveAttribute('data-stage','vehicle-dropoff');
    expect((await read()).vehicleJobs.active.vehicle).not.toBeNull();
    await page.keyboard.press('m');
    await expect(page.getByRole('dialog')).toContainText('Purple diamond: Vehicle drop-off');
    await page.keyboard.press('m');
    const target=offer.job.dropoff;
    for(let i=0;i<55;i++){
      const s=await read(), car=s.driving.find(car=>car.id===id);
      const dx=target.x-car.pose.position.x;
      const speed=Math.hypot(car.vx,car.vz);
      if(Math.hypot(dx,target.z-car.pose.position.z)<2.4 && speed<.8)break;
      const key=dx<1.6||speed>Math.sqrt(Math.max(0,dx-1.6)*8)?'KeyS':'KeyW';
      await advance(1,[key],100);
    }
    const before=(await read()).driving.find(car=>car.id===id);
    await expect(hint,`Near drop-off at ${JSON.stringify(before.pose.position)}`).toContainText('Deliver vehicle');
    await advance(1,['KeyE']);
    await expect(cash).toHaveText(dollars);
    expect((await read()).interaction.mounted).toBeNull();
    await expect(page.locator('.game-reward')).toContainText('Vehicle delivered');
    await advance(1,['KeyE']);
    await expect(cash).toHaveText(dollars);
    if((await read()).interaction.mounted)await advance(1,['KeyE']);
    expect((await read()).interaction.mounted).toBeNull();
  }
  await deliver('parked:6','$200');
  expect((await read()).vehicleJobs.completed).toBe(1);
  await walk(236,7.67);
  await deliver('parked:7','$400');
  expect((await read()).vehicleJobs.completed).toBe(2);

  await page.locator('#developer-menu').evaluate(menu=>{menu.open=true;});
  await page.getByRole('button',{name:'Stop scene'}).click();
  await expect(status).toHaveAttribute('data-state','stopped');
  await expect(cash).toHaveCount(0);
  expect((await read()).gpuBytes).toBe(0);
  expect(errors).toEqual([]);
});

test('F059 leaving a boarded car behind lets it unload and ends the job without payment',async({page})=>{
  test.setTimeout(90000);
  const {advance,read}=await setup(page);
  await advance(1,['KeyE']);
  await advance(2,['KeyS'],70);
  await advance(1,['KeyE']);
  expect((await read()).interaction.mounted).toBe('parked:6');
  await advance(2);
  await advance(1,['KeyE']);
  const initial=await read();
  expect(initial.interaction.mounted).toBeNull();
  expect(initial.vehicleJobs.active.vehicle).not.toBeNull();
  await expect(page.locator('.game-delivery')).toContainText('Return to the assigned vehicle');
  // Stay south of the town facades and leave the vehicle's normal streaming radius.
  for(let i=0;i<18;i++){
    await advance(10,['ShiftLeft','KeyA']);
    if(!(await read()).vehicleJobs.active)break;
  }
  const state=await read();
  expect(state.vehicleJobs).toMatchObject({active:null,completed:0,notice:'Vehicle lost. Pick another job.'});
  expect(state.driving.find(car=>car.id==='parked:6')).toBeUndefined();
  await expect(page.locator('#wallet-balance')).toHaveText('$0');
});
