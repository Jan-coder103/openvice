import { expect,test } from '@playwright/test';

const saveKey = 'openvice.progress.inspection';
const lot = '/?inspect=1&start=dealer&missions=1&workshop=1&fuel=1&save=1&time=day&quality=low&backend=webgl2';
async function setup(page, balance, view = '') {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(({key,balance})=>{
    if (!localStorage.getItem(key)) localStorage.setItem(key,JSON.stringify({
      version:1,place:null,balance,completedDeliveries:[],vehicleDeliveries:1,garage:null,
    }));
    let time=0,id=0;
    const pending = new Map();
    window.requestAnimationFrame = cb=>{pending.set(++id,cb);return id;};
    window.cancelAnimationFrame = key=>pending.delete(key);
    window.stepDealer = (count,keys)=>{
      for(const code of keys) window.dispatchEvent(new KeyboardEvent('keydown',{code,bubbles:true}));
      for(let f=0;f<count;f++){
        time+=95;
        const batch=[...pending.values()];pending.clear();
        for(const cb of batch)cb(time);
      }
      for(const code of keys) window.dispatchEvent(new KeyboardEvent('keyup',{code,bubbles:true}));
    };
  },{key:saveKey,balance});
  const advance = (n=1,keys=[])=>page.evaluate(([n,keys])=>window.stepDealer(n,keys),[n,keys]);
  const read = ()=>page.locator('#scene-diagnostics').evaluate(out=>JSON.parse(out.textContent));
  const saved = ()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),saveKey);
  const ready = async ()=>{
    const status = page.locator('#scene-status');
    await expect(status).toHaveAttribute('data-state',/^(running|failed)$/,{timeout:25000});
    if (await status.getAttribute('data-state')==='failed') {
      test.skip(!await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2'))),'WebGL 2 unavailable.');
    }
    await expect(status).toHaveAttribute('data-state','running');
    await page.locator('#developer-menu').evaluate(menu=>{menu.open=false;});
    await expect.poll(async()=>{await advance(1);return (await read()).physics.steps;},{timeout:20000}).toBeGreaterThan(8);
  };
  await page.goto(lot + (view ? '&dealer-view='+view : ''));
  await ready();
  return {advance,read,saved,ready,errors};
}

test('F083 buys once, loads the purchased title from disk and retrieves exactly one live car', async ({page})=>{
  test.setTimeout(110000);
  await page.setViewportSize({width:1060,height:720});
  const {advance,read,saved,ready,errors}=await setup(page,200);
  const names=(await read()).dealer.display;
  expect(names.slice(0,3)).toEqual(['showroom:minivan','showroom:pickup','showroom:delivery-van']);
  expect(new Set(names).size).toBe(10);
  expect((await read()).parked.some(c=>c.id.startsWith('showroom:'))).toBe(false);
  await expect.poll(async()=>{await advance();return (await read()).scenery.models['boxy-delivery-van-a3ceae'];},{timeout:16000}).toBe('ready');
  if (process.env.OPENVICE_DEALER_SCREENSHOTS)
    await page.screenshot({path:process.env.OPENVICE_DEALER_SCREENSHOTS+'/Autohaus-Showroom.png'});
  await expect(page.locator('#vehicle-hint')).toContainText('Browse cars');
  await advance(1,['KeyE']);
  const dealer=page.getByRole('dialog',{name:'Suncoast Motors'});
  await expect(dealer).toBeVisible();
  const buy=dealer.getByRole('button',{name:'Buy Coastal pickup for $200'});
  await expect(dealer.getByRole('button',{name:'Buy Delivery van for $350'})).toBeDisabled();
  await expect(buy).toBeEnabled();
  if (process.env.OPENVICE_DEALER_SCREENSHOTS)
    await page.screenshot({path:process.env.OPENVICE_DEALER_SCREENSHOTS+'/catalog.png'});
  // Queue repeated clicks before the simulation processes them.
  await buy.click();
  await buy.click();
  await advance();
  await expect(dealer).toContainText('Coastal pickup purchased');
  await expect(dealer).toContainText('Garage slot occupied');
  await expect(buy).toBeDisabled();
  const title=(await saved()).garage;
  expect(title).toMatchObject({source:'dealer:pickup',definition:'pickup',paint:'coral',integrity:1});
  expect((await saved()).balance).toBe(0);
  await page.reload();
  await ready();
  expect((await read()).garage.slot).toMatchObject(title);
  // Set only the arrival point, preserving the actual just-written transaction record.
  await page.evaluate(key=>{
    const value=JSON.parse(localStorage.getItem(key));
    value.place={x:225,z:16,worldRevision:6};
    localStorage.setItem(key,JSON.stringify(value));
  },saveKey);
  await page.reload();
  await ready();
  const garage=page.getByRole('dialog',{name:'Beachside Workshop'});
  await advance(1,['KeyE']);
  await garage.getByRole('button',{name:'Retrieve car'}).click();
  await advance();
  const active=await read();
  expect(active.garage.checkedOut).toBe(true);
  expect(active.driving.filter(car=>car.id==='garage:personal')).toHaveLength(1);
  expect(active.parked.find(car=>car.id==='garage:personal').definition).toBe('pickup');
  await advance(1,['KeyE']);
  const seated = await read();
  expect(seated.interaction.mounted).toBe('garage:personal');
  expect(seated.fuel.fraction).toBe(1);
  await expect(page.getByRole('meter',{name:'Fuel'})).toHaveAttribute('aria-valuenow','100');
  expect((await saved()).garage).toMatchObject(title);
  await page.reload();
  await ready();
  expect((await read()).garage.slot).toMatchObject(title);
  expect((await read()).garage.checkedOut).toBe(false);
  expect((await read()).driving.filter(car=>car.id==='garage:personal')).toHaveLength(0);
  expect((await saved()).balance).toBe(0);
  expect(errors).toEqual([]);
});

test.describe('touch dealer',()=>{
  test.use({hasTouch:true,isMobile:true,viewport:{width:820,height:410}});
  test('F083 opens the catalog from the touch action and rejects an empty wallet', async ({page})=>{
    const {advance,read,errors}=await setup(page,0);
    await page.getByRole('button',{name:'Browse cars'}).tap();
    await advance();
    const dealer=page.getByRole('dialog',{name:'Suncoast Motors'});
    await expect(dealer).toBeVisible();
    await expect(dealer).toContainText('Cash $0');
    for (const button of await dealer.getByRole('button',{name:/^Buy/}).all()) await expect(button).toBeDisabled();
    expect((await read()).garage.slot).toBeNull();
    expect(errors).toEqual([]);
  });
});

test('F083 walks from the public sidewalk through the stock yard into the glass showroom',async({page})=>{
  test.setTimeout(110000);
  await page.setViewportSize({width:1320,height:840});
  const {advance,read,errors}=await setup(page,0,'gate');
  const pose=async()=> (await read()).player.pose.position;
  await expect.poll(async()=>{await advance();return (await read()).scenery.placed.filter(id=>/^(showroom:|dealer-yard:)/.test(id)).length;},
    {timeout:18000}).toBe(10);
  if(process.env.OPENVICE_DEALER_SCREENSHOTS)
    await page.screenshot({path:process.env.OPENVICE_DEALER_SCREENSHOTS+'/Autohaus-Hof.png'});
  const moveUntil=async(axis,target,code)=>{
    const start=(await pose())[axis];
    const dir=Math.sign(target-start);
    for(let i=0;i<42;i++){
      await advance(2,[code]);
      if(((await pose())[axis]-target)*dir>=0) return;
    }
    throw Error('Could not reach '+axis+' '+target+' with '+code+': '+JSON.stringify(await pose()));
  };
  await moveUntil('x',184.7,'KeyA');
  await advance(12,['KeyS']);
  expect((await pose()).z).toBeLessThan(-73.12); // The front fence is solid.
  await moveUntil('x',187.2,'KeyD');
  await moveUntil('z',-66.5,'KeyS');
  await moveUntil('x',195.75,'KeyD');
  await moveUntil('z',-64.8,'KeyS');
  expect((await pose()).z).toBeGreaterThan(-65.8);
  expect((await read()).dealer.display).toHaveLength(10);
  await moveUntil('x',204.1,'KeyD');
  await moveUntil('z',-62.65,'KeyS');
  await expect(page.locator('#vehicle-hint')).toContainText('Browse cars');
  await advance(1,['KeyE']);
  await expect(page.getByRole('dialog',{name:'Suncoast Motors'})).toBeVisible();
  expect(errors).toEqual([]);
});
