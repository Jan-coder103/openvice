import { expect,test } from '@playwright/test';

async function setup(page,flags=''){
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
  await page.goto('/?inspect=1&start=vehicle-job&missions=1&quality=low&backend=webgl2'+flags);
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

for(const persistent of [false,true]) test(persistent
  ? 'F074 reloads a real paid paint and garage transaction, then pays another repeatable job'
  : 'F072 pays for paint using a real delivery, then stores and retrieves the same car specification', async ({page}) => {
  test.setTimeout(120000);
  const {advance,read,status,errors}=await setup(page,'&workshop=1' + (persistent ? '&save=1' : ''));
  const hint=page.locator('#vehicle-hint'), cash=page.locator('#wallet-balance');
  await page.keyboard.press('m');
  await expect(page.getByRole('dialog')).toContainText('W: workshop and garage');
  await page.keyboard.press('m');
  await advance(1,['KeyE']);
  await advance(2,['KeyS'],70);
  await advance(1,['KeyE']);
  expect((await read()).interaction.mounted).toBe('parked:6');
  for(let i=0;i<60;i++){
    const c=(await read()).driving.find(car=>car.id==='parked:6');
    const dx=227.9-c.pose.position.x, speed=Math.hypot(c.vx,c.vz);
    if(Math.abs(dx)<1.9 && speed<.8)break;
    const brake=dx<1.6 || speed>Math.sqrt(Math.max(0,dx-1.6)*8);
    await advance(1,[brake?'KeyS':'KeyW'],90);
  }
  await expect(hint).toContainText('Deliver vehicle');
  await advance(1,['KeyE']);
  await expect(cash).toHaveText('$200');
  await advance(1,['KeyE']);
  expect((await read()).interaction.mounted).toBe('parked:6');
  await expect(hint).toContainText('Workshop');
  await advance(1,['KeyE']);
  const dialog=page.getByRole('dialog',{name:'Beachside Workshop'});
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button',{name:'Lagoon teal · $50'}).click();
  await advance(1);
  await expect(cash).toHaveText('$150');
  await expect(dialog.getByRole('button',{name:'Lagoon teal · $50'})).toBeDisabled();
  await dialog.getByRole('button',{name:'Store car'}).click();
  await advance(1);
  await expect(dialog).toBeHidden();
  let state=await read();
  expect(state.interaction.mounted).toBeNull();
  expect(state.driving.find(car=>car.id==='parked:6')).toBeUndefined();
  const stored = state.garage.slot;
  expect(stored).toMatchObject({source:'parked:6',definition:'delivery-van',paint:'teal'});
  const saveKey='openvice.progress.inspection';
  if(persistent){
    const saved=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),saveKey);
    expect(saved).toMatchObject({balance:150,vehicleDeliveries:1,garage:stored});
    expect(saved.place).not.toBeNull();
    await page.reload();
    await expect(status).toHaveAttribute('data-state','running',{timeout:20000});
    await page.locator('#developer-menu').evaluate(menu=>{menu.open=false;});
    await advance(6);
    await expect(cash).toHaveText('$150');
    const resumed=await read();
    expect(resumed.garage.slot).toEqual(stored);
    expect(resumed.player.pose.position.x).toBeCloseTo(saved.place.x,1);
    expect(resumed.player.pose.position.z).toBeCloseTo(saved.place.z,1);
    expect(resumed.vehicleJobs.active).toBeNull();
  }
  for(let i=0;i<18;i++){
    const p=(await read()).player.pose.position;
    if(Math.hypot(p.x-227,p.z-16)<3.05)break;
    const input=Math.abs(p.x-227)>Math.abs(p.z-16)?(p.x>227?'KeyA':'KeyD'):(p.z>16?'KeyW':'KeyS');
    await advance(1,[input]);
  }
  await advance(7);
  await expect(hint).toContainText('Open garage');
  await advance(1,['KeyE']);
  await dialog.getByRole('button',{name:'Retrieve car'}).click();
  await advance(1);
  if(await dialog.isVisible()){
    // The safe-spawn guard must reject a walker inside the vehicle footprint.
    await dialog.getByRole('button',{name:'Close (Esc)'}).click();
    for(let i=0;i<12;i++){
      const p=(await read()).player.pose.position;
      if(Math.hypot(p.x-227,p.z-16)<3.9 && Math.abs(p.x-227)>1.65)break;
      await advance(1,[p.x>227?'KeyD':'KeyA']);
    }
    await advance(1,['KeyE']);
    await dialog.getByRole('button',{name:'Retrieve car'}).click();
    await advance(1);
  }
  await expect(dialog).toBeHidden();
  state=await read();
  expect(state.garage.checkedOut).toBe(true);
  expect(state.garage.paints['garage:personal']).toBe('teal');
  expect(state.driving.filter(car=>car.id==='garage:personal')).toHaveLength(1);
  expect(state.parked.find(car=>car.id==='garage:personal').definition).toBe('delivery-van');
  await expect(cash).toHaveText('$150');
  if(persistent){
    expect(state.parked.find(car=>car.id==='garage:personal').damage.integrity).toBe(stored.integrity);
    expect(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)).garage,saveKey)).toBeNull();
    const walk=async(x,z)=>{
      for(let i=0;i<60;i++){
        const p=(await read()).player.pose.position, dx=x-p.x, dz=z-p.z;
        if(Math.hypot(dx,dz)<.4)return;
        const key=Math.abs(dx)>Math.abs(dz)?dx>0?'KeyD':'KeyA':dz>0?'KeyS':'KeyW';
        await advance(1,[key],100);
      }
      throw Error('Could not reach parked:7: ' + JSON.stringify((await read()).player.pose.position));
    };
    await walk(226.5,10.05);
    await walk(232,7.05);
    await walk(236,8.05);
    await expect(hint).toContainText('Accept vehicle job');
    await advance(1,['KeyE']);
    await advance(1,['KeyE']);
    expect((await read()).interaction.mounted).toBe('parked:7');
    for(let i=0;i<65;i++){
      const c=(await read()).driving.find(car=>car.id==='parked:7');
      const dx=257-c.pose.position.x, speed=Math.hypot(c.vx,c.vz);
      if(Math.hypot(dx,10.55-c.pose.position.z)<2.4 && speed<.8)break;
      const brake=dx<1.6 || speed>Math.sqrt(Math.max(0,dx-1.6)*8);
      await advance(1,[brake?'KeyS':'KeyW'],90);
    }
    await expect(hint).toContainText('Deliver vehicle');
    await advance(1,['KeyE']);
    await advance(1,['KeyE']);
    await expect(cash).toHaveText('$350');
    expect((await read()).vehicleJobs.completed).toBe(2);
    expect(errors).toEqual([]);
    return;
  }
  await page.locator('#developer-menu').evaluate(menu=>{menu.open=true;});
  await page.getByRole('button',{name:'Stop scene'}).click();
  await expect(status).toHaveAttribute('data-state','stopped');
  await page.getByRole('button',{name:'Start scene'}).click();
  await expect(status).toHaveAttribute('data-state','running');
  await advance(4);
  await expect(cash).toHaveText('$0');
  expect((await read()).garage.slot).toBeNull();
  expect(errors).toEqual([]);
});

test('Open garage bay keeps a stored van driveable and the roof cutaway follows the player', async ({page}) => {
  test.setTimeout(80000);
  const slot = {source:'parked:6',definition:'delivery-van',scale:.84,integrity:.92,paint:'teal'};
  await page.addInitScript(record => {
    if (localStorage.getItem('openvice.progress.inspection')) return;
    localStorage.setItem('openvice.progress.inspection',JSON.stringify({version:1,
      place:{x:225,z:16,worldRevision:6},balance:130,completedDeliveries:[],vehicleDeliveries:0,garage:record}));
  },slot);
  const {advance,read}=await setup(page,'&workshop=1&save=1&time=day');
  const dialog=page.getByRole('dialog',{name:'Beachside Workshop'});
  expect((await read()).workshopRoofVisible).toBe(false);
  await advance(1,['KeyE']);
  await dialog.getByRole('button',{name:'Retrieve car'}).click();
  await advance(1);
  await expect(dialog).toBeHidden();
  expect((await read()).garage.checkedOut).toBe(true);
  await advance(1,['KeyE']);
  expect((await read()).interaction.mounted).toBe('garage:personal');
  await advance(8);
  await advance(1,['KeyE']);
  await dialog.getByRole('button',{name:'Coral red · $50'}).click();
  await advance(1);
  await expect(page.locator('#wallet-balance')).toHaveText('$80');
  await dialog.getByRole('button',{name:'Store car'}).click();
  await advance(1);
  await expect(dialog).toBeHidden();
  expect((await read()).garage.slot).toMatchObject({...slot,paint:'coral'});

  await page.reload();
  await expect(page.locator('#scene-status')).toHaveAttribute('data-state','running',{timeout:20000});
  await page.locator('#developer-menu').evaluate(menu=>{menu.open=false;});
  await advance(8);
  expect((await read()).garage.slot).toMatchObject({...slot,paint:'coral'});
  await advance(1,['KeyE']);
  await dialog.getByRole('button',{name:'Retrieve car'}).click();
  await advance(1);
  await expect(dialog).toBeHidden();
  await advance(1,['KeyE']);
  expect((await read()).interaction.mounted).toBe('garage:personal');
  let van;
  for(let i=0;i<40;i++){
    await advance(1,['KeyW'],90);
    van=(await read()).driving.find(car=>car.id==='garage:personal');
    if(van.pose.position.z<9.5)break;
  }
  expect(van.pose.position.z).toBeLessThan(9.5);
  expect((await read()).workshopRoofVisible).toBe(true);
});
