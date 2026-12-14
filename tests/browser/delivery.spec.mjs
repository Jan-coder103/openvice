import { expect,test } from '@playwright/test';

test('F087 carry a supermarket delivery across the real island, get paid once and see the next job',async({page})=>{
  await page.emulateMedia({ reducedMotion: 'reduce' });
  test.setTimeout(150000);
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
  await page.goto('/?inspect=1&start=delivery&missions=1&interiors=1&quality=low&backend=webgl2');
  const status=page.locator('#scene-status');
  await expect(status).toHaveAttribute('data-state',/^(running|failed)$/,{timeout:20000});
  if(await status.getAttribute('data-state')==='failed')
    test.skip(!await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2'))),'WebGL 2 unavailable.');
  await expect(status).toHaveAttribute('data-state','running');
  await expect.poll(async()=>{await advance(2);return (await read()).physics.steps;},{timeout:20000}).toBeGreaterThan(15);
  await page.locator('#developer-menu').evaluate(menu=>{menu.open=false;});
  const cash=page.locator('#wallet-balance'), hud=page.locator('.game-delivery');
  await expect(cash).toHaveText('$0');
  await expect(hud).toHaveAttribute('data-stage','pickup');
  await expect(page.locator('#vehicle-hint')).toContainText('Pick up delivery');
  await page.keyboard.press('m');
  await expect(page.getByRole('dialog')).toContainText('Purple diamond: Supermarket');
  await advance(1,['KeyE']);
  expect((await read()).deliveries.active).toBeNull();
  await page.keyboard.press('m');
  await advance(1,['KeyE']);
  await expect(hud).toHaveAttribute('data-stage','dropoff');
  await page.getByRole('button',{name:'Cancel delivery'}).click();
  await advance(1);
  await expect(hud).toHaveAttribute('data-stage','pickup');
  await expect(cash).toHaveText('$0');
  await advance(1,['KeyE']);
  await page.keyboard.press('m');
  await expect(page.getByRole('dialog')).toContainText('Purple diamond: Marina office');
  await page.keyboard.press('m');

  const start=(await read()).world.playerTile.id;
  async function walkTo(x,z){
    let delta;
    for(let i=0;i<80;i++){
      const p=(await read()).player.pose.position;
      const dx=x-p.x,dz=z-p.z;
      delta=Math.hypot(dx,dz);
      if(delta<.82)break;
      const keys=['ShiftLeft'];
      const ratio=Math.min(Math.abs(dx),Math.abs(dz))/Math.max(Math.abs(dx),Math.abs(dz));
      if(Math.abs(dx)>=Math.abs(dz)||ratio>.76)keys.push(dx>0?'KeyD':'KeyA');
      if(Math.abs(dz)>=Math.abs(dx)||ratio>.76)keys.push(dz>0?'KeyS':'KeyW');
      await advance(Math.min(7,Math.max(1,Math.floor(delta*.75))),keys);
    }
    const p=(await read()).player.pose.position;
    expect(delta,`Reached waypoint ${x},${z}; player at ${p.x},${p.z}`).toBeLessThan(1.35);
  }
  await walkTo(197,-120.12);
  await expect(page.locator('#vehicle-hint')).toContainText('Finish or cancel the active job');
  await advance(2,['KeyE']);
  await expect(page.locator('.interior-location')).toHaveCount(0);
  expect((await read()).deliveries.active).toBe('harbor-parcel');
  await walkTo(197,-111.5);
  for(const [x,z] of [[209,-117],[212,-120],[284,-192],[307,-206],[314,-205.56]]) await walkTo(x,z);
  expect((await read()).world.playerTile.id).not.toBe(start);
  await expect(page.locator('#vehicle-hint')).toContainText('Hand over delivery');
  await advance(1,['KeyE']);
  // Base $95, plus the $50 speed bonus when the walk beats the 47 s par time.
  await expect(cash).toHaveText(/^\$(95|145)$/);
  const paid=await cash.textContent();
  await expect(page.locator('.game-reward')).toContainText('Delivery complete');
  // The next supermarket job is already on offer at the pickup.
  await expect(hud).toHaveAttribute('data-stage','pickup');
  await expect(hud).toContainText('Palm Cup Café');
  await advance(2,['KeyE']);
  await expect(cash).toHaveText(paid);
  expect((await read()).deliveries.completed).toEqual(['harbor-parcel']);
  await advance(34);
  await expect(page.locator('.game-reward')).toBeHidden();
  // The door is up the approach, distinct from the parcel handover on the sidewalk.
  await advance(4,['KeyS']);
  await expect(page.locator('#vehicle-hint')).toContainText('Enter Marina office');
  await advance(1,['KeyE']);
  await expect(page.locator('.interior-location')).toHaveText('Marina office');
  await expect(status).toHaveAttribute('data-state','running');
  await expect(cash).toHaveText(paid);
  await advance(2,['KeyE']);
  await expect(page.locator('.interior-location')).toHaveCount(0);
  await expect(status).toHaveAttribute('data-state','running');
  await advance(5);
  await expect(cash).toHaveText(paid);
  expect((await read()).deliveries.completed).toEqual(['harbor-parcel']);


  await page.locator('#developer-menu').evaluate(menu=>{menu.open=true;});
  await page.getByRole('button',{name:'Stop scene'}).click();
  await expect(status).toHaveAttribute('data-state','stopped');
  await expect(cash).toHaveCount(0);
  expect((await read()).gpuBytes).toBe(0);
  await page.getByRole('button',{name:'Start scene'}).click();
  await expect(status).toHaveAttribute('data-state','running');
  await advance(4);
  await expect(cash).toHaveText('$0');
  await expect(hud).toHaveAttribute('data-stage','pickup');
  expect(errors).toEqual([]);
});
