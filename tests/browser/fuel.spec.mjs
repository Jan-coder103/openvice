import { expect,test } from '@playwright/test';

const checkpoint = {version:1,place:null,balance:75,completedDeliveries:[],vehicleDeliveries:0,garage:null};
async function setup(page, options = {}) {
  const { paid = false, approach = false, reserve = false, touch = false, stored, van = false } = options;
  const pageErrors = [];
  page.on('pageerror', e => pageErrors.push(e.message));
  await page.setViewportSize(touch ? {width:880,height:430} : {width:1120,height:720});
  const saved = stored === undefined ? checkpoint : {...checkpoint,
    place:{x:225,z:16,worldRevision:6},
    garage:{source:'parked:6',definition:'delivery-van',scale:.84,integrity:.92,paint:'teal',fuel:stored}};
  await page.addInitScript(({saving,save})=>{
    if (saving && !sessionStorage.getItem('seed-fuel')) {
      localStorage.setItem('openvice.progress.inspection',JSON.stringify(save));
      sessionStorage.setItem('seed-fuel','1');
    }
    let now=0,id=0;
    const pending=new Map();
    window.requestAnimationFrame=cb=>{pending.set(++id,cb);return id;};
    window.cancelAnimationFrame=key=>pending.delete(key);
    window.stepFuelGame=(frames,codes,dt)=>{
      for(const code of codes) window.dispatchEvent(new KeyboardEvent('keydown',{code,bubbles:true}));
      for(let f=0;f<frames;f++){
        now+=dt;
        const batch=[...pending.values()];
        pending.clear();
        for(const cb of batch) cb(now);
      }
      for(const code of codes) window.dispatchEvent(new KeyboardEvent('keyup',{code,bubbles:true}));
    };
  },{saving:paid || stored !== undefined,save:saved});
  await page.goto('/?inspect=1&fuel=1&time=day&quality=balanced&camera=calibrated&backend=webgl2'
    +(stored === undefined ? '&start=fuel' : '&workshop=1')
    +(paid || stored !== undefined ? '&save=1':'')
    +(approach?'&fuel-approach=1':'')+(van?'&fuel-vehicle=delivery-van':'')+(reserve?'&fuel-start=reserve':''));
  const ready = page.locator('#scene-status');
  await expect(ready).toHaveAttribute('data-state',/^(running|failed)$/,{timeout:20000});
  if(await ready.getAttribute('data-state')==='failed')
    test.skip(!await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2'))),'WebGL 2 unavailable.');
  await expect(ready).toHaveAttribute('data-state','running');
  await page.locator('#developer-menu').evaluate(menu=>{menu.open=false;});
  const read=()=>page.locator('#scene-diagnostics').evaluate(out=>JSON.parse(out.textContent));
  const tick=(n=1,keys=[],dt=125)=>page.evaluate(([n,keys,dt])=>window.stepFuelGame(n,keys,dt),[n,keys,dt]);
  await tick(8);
  return {read,tick,pageErrors};
}

test('F082 approaches the real pump, confirms one paid refill and can drive away',async({page})=>{
  const {read,tick,pageErrors}=await setup(page,{paid:true,approach:true});
  await tick(1,['KeyE']);
  const initial=await read();
  expect(initial.interaction.mounted).toBe('fuel:preview');
  expect(initial.fuel.atStation).toBe(false);
  await expect(page.getByRole('meter',{name:'Fuel'})).toHaveAttribute('aria-valuenow','18');

  // The staged car is on the apron but outside the marked receiving area.
  // Leave E alone until a real brake step has stopped it at the pump.
  await tick(14,['KeyW'],50);
  const moving=await read();
  expect(moving.player.pose.position.z).toBeGreaterThan(initial.player.pose.position.z+1);
  expect(moving.fuel.fraction).toBeLessThan(initial.fuel.fraction);
  expect(moving.fuel.atStation).toBe(false);
  for(let i=0;i<65;i++){
    await tick(1,['KeyS'],1000/60);
    if((await read()).fuel.atStation) break;
  }
  expect((await read()).fuel.atStation, JSON.stringify((await read()).player)).toBe(true);
  await tick(1,['KeyE']);
  const dialog=page.getByRole('dialog',{name:'Island Fuel'});
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('Tank 18% · Cash $75');
  if(process.env.OPENVICE_FUEL_SCREENSHOTS){
    await expect.poll(async()=>{await tick(1);return (await read()).scenery.models['globe-gas-pump-b8e80d'];}).toBe('ready');
    await page.screenshot({path:process.env.OPENVICE_FUEL_SCREENSHOTS+'/F082-refuel.png'});
  }
  await dialog.getByRole('button',{name:'Refuel to 100% · $51',exact:true}).click();
  await tick(2);
  expect((await read()).wallet.balance).toBe(24);
  expect((await read()).fuel.fraction).toBeGreaterThan(.999);
  await expect(dialog).toContainText('Fuel added · $51');
  await expect(dialog.getByRole('button',{name:/refuel to/i})).toBeHidden();
  await dialog.getByRole('button',{name:'Close (Esc)'}).click();
  const stoppedZ=(await read()).player.pose.position.z;
  await tick(30,['KeyS'],50);
  expect((await read()).player.pose.position.z).toBeLessThan(stoppedZ-1);
  expect((await read()).fuel.fraction).toBeLessThan(.9999);
  expect((await read()).fuel.atStation).toBe(false);
  expect((await read()).wallet.balance).toBe(24);
  expect(pageErrors).toEqual([]);
});

test('F082 zero-cash emergency fuel and a safe exit work through touch',async({browser})=>{
  const context=await browser.newContext({hasTouch:true,viewport:{width:880,height:430}});
  const page=await context.newPage();
  const {read,tick,pageErrors}=await setup(page,{reserve:true,touch:true});
  await page.getByRole('button',{name:'Enter vehicle',exact:true}).tap();
  await tick(2);
  expect((await read()).fuel.status).toBe('reserve');
  const gauge=page.getByRole('meter',{name:'Fuel'});
  await expect(gauge).toHaveAttribute('aria-valuetext','Empty; low-speed reserve');
  const bounds = await gauge.boundingBox(), map = await page.locator('.game-minimap-shell').boundingBox();
  expect(bounds.x).toBeGreaterThanOrEqual(map.x);
  expect(bounds.y+bounds.height).toBeLessThan(430/2);
  await page.getByRole('button',{name:'Refuel',exact:true}).tap();
  await tick(2);
  const dialog=page.getByRole('dialog',{name:'Island Fuel'});
  await dialog.getByRole('button',{name:'Emergency top-up · Free',exact:true}).tap();
  await tick(2);
  expect((await read()).fuel.fraction).toBeCloseTo(.08,3);
  expect((await read()).wallet.balance).toBe(0);
  await expect(dialog.getByRole('button',{name:'Emergency top-up · Free'})).toBeHidden();
  await dialog.getByRole('button',{name:'Close (Esc)'}).tap();
  await tick(2);
  await page.getByRole('button',{name:'Exit car',exact:true}).tap();
  await tick(2);
  expect((await read()).interaction.mounted).toBeNull();
  await expect(gauge).toBeHidden();
  expect(pageErrors).toEqual([]);
  await context.close();
});

test('F082 a partial tank survives the original garage store and scene reload',async({page})=>{
  const {read,tick,pageErrors}=await setup(page,{stored:.36});
  const dialog=page.getByRole('dialog',{name:'Beachside Workshop'});
  const checkOut=async()=>{
    await tick(1,['KeyE']);
    await dialog.getByRole('button',{name:'Retrieve car'}).click();
    await tick(2);
    await expect(dialog).toBeHidden();
    await tick(2,['KeyE']);
    expect((await read()).interaction.mounted).toBe('garage:personal');
    expect((await read()).fuel.fraction).toBeCloseTo(.36,4);
  };
  await checkOut();
  await tick(10);
  await tick(1,['KeyE']);
  await dialog.getByRole('button',{name:'Store car'}).click();
  await tick(2);
  await expect(dialog).toBeHidden();
  expect((await read()).garage.slot.fuel).toBeCloseTo(.36,4);
  await page.reload();
  await expect(page.locator('#scene-status')).toHaveAttribute('data-state','running',{timeout:20000});
  await tick(8);
  expect((await read()).garage.slot.fuel).toBeCloseTo(.36,4);
  await checkOut();
  expect(pageErrors).toEqual([]);
});

test('F082 a full-size van fits beside a pump and only makes the canopy translucent underneath',async({page})=>{
  test.setTimeout(90000);
  const {read,tick,pageErrors}=await setup(page,{paid:true,approach:true,van:true});
  await tick(1,['KeyE']);
  const initial=await read();
  expect(initial.interaction.mounted).toBe('fuel:preview');
  expect(initial.fuelCanopyTranslucent).toBe(false);
  if(process.env.OPENVICE_FUEL_SCREENSHOTS){
    await expect.poll(async()=>{await tick(1);return (await read()).scenery.models['globe-gas-pump-b8e80d'];}).toBe('ready');
    await page.screenshot({path:process.env.OPENVICE_FUEL_SCREENSHOTS+'/Tankstelle-Einfahrt.png'});
  }
  await tick(23,['KeyW'],50);
  for(let i=0;i<60;i++){
    await tick(1,['KeyS'],1000/60);
    if((await read()).fuel.atStation) break;
  }
  const stopped=await read();
  expect(stopped.fuel.atStation,JSON.stringify(stopped.player)).toBe(true);
  expect(stopped.player.pose.position.z).toBeGreaterThan(initial.player.pose.position.z+2.4);
  expect(stopped.fuelCanopyTranslucent).toBe(true);
  if(process.env.OPENVICE_FUEL_SCREENSHOTS)
    await page.screenshot({path:process.env.OPENVICE_FUEL_SCREENSHOTS+'/Tankstelle-Dach-transparent.png'});
  await tick(1,['KeyE']);
  const dialog=page.getByRole('dialog',{name:'Island Fuel'});
  await dialog.getByRole('button',{name:'Refuel to 100% · $51',exact:true}).click();
  await tick(2);
  expect((await read()).fuel.fraction).toBeGreaterThan(.999);
  await dialog.getByRole('button',{name:'Close (Esc)'}).click();
  for(let i=0;i<20;i++){
    await tick(6,['KeyS'],50);
    if((await read()).fuelCanopyTranslucent===false) break;
  }
  const departed=await read();
  expect(departed.fuelCanopyTranslucent, JSON.stringify({player:departed.player, driving:departed.driving, interaction:departed.interaction})).toBe(false);
  expect(pageErrors).toEqual([]);
});
