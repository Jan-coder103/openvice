import { test, expect } from '@playwright/test';

const saveKey='openvice.progress.inspection', audioKey='openvice.audio.inspection';
async function setup(page, initial) {
  const pageErrors=[];
  page.on('pageerror',error=>pageErrors.push(error.message));
  await page.setViewportSize({width:840,height:600});
  await page.addInitScript(({key,initial})=>{
    if (initial !== null && !sessionStorage.getItem('seed-once')) {
      localStorage.setItem(key,initial);
      sessionStorage.setItem('seed-once','1');
    }
    let time=0,id=0;
    const pending=new Map();
    window.requestAnimationFrame=cb=>{pending.set(++id,cb);return id;};
    window.cancelAnimationFrame=key=>pending.delete(key);
    window.stepGame=(count,keys)=>{
      for(const code of keys)window.dispatchEvent(new KeyboardEvent('keydown',{code,bubbles:true}));
      for(let f=0;f<count;f++){
        time+=125;
        const batch=[...pending.values()];pending.clear();
        for(const cb of batch)cb(time);
      }
      for(const code of keys)window.dispatchEvent(new KeyboardEvent('keyup',{code,bubbles:true}));
    };
  },{key:saveKey,initial});
  const advance=(n=1,keys=[])=>page.evaluate(([n,keys])=>window.stepGame(n,keys),[n,keys]);
  const read=()=>page.locator('#scene-diagnostics').evaluate(out=>JSON.parse(out.textContent));
  const status=page.locator('#scene-status');
  const ready=async()=>{
    await expect(status).toHaveAttribute('data-state',/^(running|failed)$/,{timeout:20000});
    if(await status.getAttribute('data-state')==='failed')
      test.skip(!await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2'))),'WebGL 2 unavailable.');
    await expect(status).toHaveAttribute('data-state','running');
    await advance(6);
  };
  await page.goto('/?inspect=1&save=1&start=vehicle-job&missions=1&workshop=1&quality=low&backend=webgl2');
  await ready();
  await page.locator('#developer-menu').evaluate(menu=>{menu.open=false;});
  return {advance,read,status,ready,pageErrors};
}

const example = {version:1,place:{x:197,z:-125,worldRevision:6},balance:130,completedDeliveries:['harbor-parcel'],
  vehicleDeliveries:1,garage:null};

test('F074 Esc pauses; settings, exit and confirmed reset work from the real game',async({page})=>{
  test.setTimeout(80000);
  const {advance,read,status,ready,pageErrors}=await setup(page,JSON.stringify(example));
  const cash=page.locator('#wallet-balance');
  await expect(cash).toHaveText('$130');
  // The saved coordinate is inside a solid supermarket. Safe fallback retains the money.
  const resume=await read();
  expect(resume.player.pose.position.x).toBeCloseTo(216,1);
  expect(resume.deliveries.completed).toEqual(['harbor-parcel']);
  await page.keyboard.press('Escape');
  const pause=page.getByRole('dialog',{name:'Paused'});
  await expect(pause.getByRole('button',{name:'Resume'})).toBeFocused();
  const ticks=(await read()).physics.steps;
  await advance(60,['KeyD']);
  expect((await read()).physics.steps).toBe(ticks);
  await pause.getByRole('button',{name:'Settings'}).click();
  const settings=page.getByRole('dialog',{name:'Settings'});
  await expect(settings).toContainText(/Version \d+\.\d+\.\d+/);
  const volume=settings.getByRole('slider',{name:'Volume'});
  await volume.fill('.37');
  await settings.getByRole('button',{name:'Mute'}).click();
  await expect(settings.getByRole('button',{name:'Mute'})).toHaveAttribute('aria-pressed','true');
  await page.keyboard.press('Escape');
  await pause.getByRole('button',{name:'Resume'}).click();
  await advance(2);
  expect((await read()).physics.steps).toBeLessThanOrEqual(ticks+8);

  await page.keyboard.press('Escape');
  await pause.getByRole('button',{name:'Exit'}).click();
  await expect(status).toHaveAttribute('data-state','stopped');
  await expect(page.locator('#world-view > canvas')).toHaveCount(0);
  await page.getByRole('button',{name:'Play',exact:true}).click();await page.getByRole('button',{name:/Original island/}).click();
  await ready();
  await expect(cash).toHaveText('$130');
  await page.reload();
  await ready();
  await expect(cash).toHaveText('$130');
  await page.keyboard.press('Escape');
  await pause.getByRole('button',{name:'Settings'}).click();
  await expect(settings.getByRole('slider',{name:'Volume'})).toHaveValue('0.37');
  await expect(settings.getByRole('button',{name:'Mute'})).toHaveAttribute('aria-pressed','true');
  await settings.getByRole('button',{name:'Reset progress'}).click();
  const confirm=page.getByRole('dialog',{name:'Reset progress?'});
  await confirm.getByRole('button',{name:'Cancel'}).click();
  await expect(cash).toHaveText('$130');
  await settings.getByRole('button',{name:'Reset progress'}).click();
  await confirm.getByRole('button',{name:'Delete progress'}).click();
  await expect(status).toHaveAttribute('data-state','stopped');
  expect(await page.evaluate(key=>localStorage.getItem(key),saveKey)).toBeNull();
  expect(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),audioKey)).toEqual({volume:.37,muted:true,channels:{footsteps:1,engines:1,siren:1,shots:1}});
  await page.getByRole('button',{name:'Play',exact:true}).click();await page.getByRole('button',{name:/Original island/}).click();
  await ready();
  await expect(cash).toHaveText('$0');
  expect((await read()).deliveries.completed).toEqual([]);
  expect(pageErrors).toEqual([]);
});

test('F074 an unreadable checkpoint reports degraded saving and preserves the original bytes',async({page})=>{
  const {advance,read,pageErrors}=await setup(page,'{truncated');
  await expect(page.locator('.local-save-warning').filter({hasText:'Saved progress could not be read.'})).toBeVisible();
  await advance(48);
  expect((await read()).physics.steps).toBeGreaterThan(300);
  expect(await page.evaluate(key=>localStorage.getItem(key),saveKey)).toBe('{truncated');
  expect(pageErrors).toEqual([]);
});
