import { expect,test } from '@playwright/test';

test.use({viewport:{width:844,height:390}, hasTouch:true, deviceScaleFactor:1});
test.skip(({browserName})=>browserName!=='chromium','Native phone viewport and touch injection use Chromium.');

async function setup(page, route){
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.addInitScript(()=>{
    let time=0,id=0;
    const pending=new Map();
    window.requestAnimationFrame=cb=>{pending.set(++id,cb);return id;};
    window.cancelAnimationFrame=key=>pending.delete(key);
    window.stepTouch=(count,ms)=>{
      for(let f=0;f<count;f++){
        time+=ms;
        const batch=[...pending.values()];pending.clear();
        for(const cb of batch)cb(time);
      }
    };
  });
  const emulation=await page.context().newCDPSession(page);
  const viewport=page.viewportSize();
  await emulation.send('Emulation.setDeviceMetricsOverride',{...viewport,deviceScaleFactor:1,mobile:true});
  await emulation.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
  const advance=(n=1,ms=125)=>page.evaluate(([n,ms])=>window.stepTouch(n,ms),[n,ms]);
  const read=()=>page.locator('#scene-diagnostics').evaluate(out=>JSON.parse(out.textContent));
  const status=page.locator('#scene-status');
  await page.goto('/?inspect=1&quality=low&backend=webgl2&'+route);
  await expect(status).toHaveAttribute('data-state',/^(running|failed)$/,{timeout:20000});
  if(await status.getAttribute('data-state')==='failed')
    test.skip(!await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2'))),'WebGL 2 unavailable.');
  await expect(status).toHaveAttribute('data-state','running');
  await page.locator('#developer-menu').evaluate(menu=>{menu.open=false;});
  await advance(6);
  await expect(page.getByRole('region',{name:'Touch controls'})).toBeVisible();
  expect(await page.evaluate(()=>matchMedia('(pointer:coarse)').matches)).toBe(true);
  return {advance,read,status,errors};
}

const center=async(locator,id=1,dx=0,dy=0)=>{
  const rect=await locator.boundingBox();
  if(!rect)throw Error('Control was not visible: '+locator);
  return {x:Math.round(rect.x+rect.width/2+dx),y:Math.round(rect.y+rect.height/2+dy),id};
};

test('F064 phone touch walks, drives, completes a real delivery, opens map and pauses',async({page})=>{
  test.setTimeout(110000);
  const {advance,read,status,errors}=await setup(page,'start=vehicle-job&missions=1');
  const controls=page.getByRole('region',{name:'Touch controls'});
  const stick=controls.getByRole('img',{name:'Movement stick'});
  const pause=page.getByRole('button',{name:'Pause game'});
  const shell=await page.locator('.game-minimap-shell').boundingBox();
  const pad=await stick.boundingBox();
  expect(shell.x).toBeLessThan(35);
  expect(shell.y).toBeLessThan(35);
  expect(pad.y).toBeGreaterThan(240);
  expect(shell.y + shell.height).toBeLessThan(pad.y);
  const client=await page.context().newCDPSession(page);
  const press=async(...points)=>client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:points});
  const release=async()=>client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  const stepWith=async(button,n=1,ms=100)=>{
    await press(await center(button));
    await advance(n,ms);
    await release();
  };

  const mapButton=page.getByRole('button',{name:'Open island map'});
  await mapButton.tap();
  const map=page.getByRole('dialog',{name:'Island map'});
  await expect(map).toBeVisible();
  await map.getByRole('button',{name:'Close',exact:false}).tap();
  const before=(await read()).player.pose.position;
  await press(await center(stick,1,0,33),await center(controls.getByRole('button',{name:'Sprint'}),2));
  await advance(2,70);
  await release();
  const moved=(await read()).player.pose.position;
  expect(moved.z).toBeGreaterThan(before.z+.33);
  await advance(3);
  expect((await read()).player.pose.position.z).toBeCloseTo(moved.z,1);
  await controls.getByRole('button',{name:'Accept job'}).tap();
  await advance();
  expect((await read()).vehicleJobs.active.job.siteId).toBe('parked:6');
  await controls.getByRole('button',{name:'Enter vehicle'}).tap();
  await advance();
  expect((await read()).interaction.mounted).toBe('parked:6');
  const gas=controls.getByRole('button',{name:'Gas'}), brake=controls.getByRole('button',{name:'Brake / reverse'});
  await expect(controls.getByRole('img',{name:'Steering stick'})).toBeVisible();
  await stepWith(gas,5);
  expect(Math.hypot((await read()).driving[0].vx,(await read()).driving[0].vz)).toBeGreaterThan(1);
  const target=(await read()).vehicleJobs.active.job.dropoff;
  for(let i=0;i<60;i++){
    const current=(await read()).driving.find(car=>car.id==='parked:6');
    const dx=target.x-current.pose.position.x, speed=Math.hypot(current.vx,current.vz);
    if(Math.hypot(dx,target.z-current.pose.position.z)<2.4 && speed<.8)break;
    await stepWith(dx<1.6 || speed>Math.sqrt(Math.max(0,dx-1.6)*8) ? brake : gas);
  }
  await controls.getByRole('button',{name:'Deliver vehicle'}).tap();
  await advance();
  await expect(page.locator('#wallet-balance')).toHaveText('$200');
  expect((await read()).interaction.mounted).toBeNull();

  await pause.tap();
  await expect(page.getByRole('dialog',{name:'Paused'})).toBeVisible();
  const steps=(await read()).physics.steps;
  await advance(30);
  expect((await read()).physics.steps).toBe(steps);
  await page.getByRole('button',{name:'Resume'}).tap();
  await advance(3);
  expect((await read()).physics.steps).toBeGreaterThan(steps);
  await expect(status).toHaveAttribute('data-state','running');
  if (process.env.OPENVICE_TOUCH_SHOTS) {
    await page.screenshot({path:process.env.OPENVICE_TOUCH_SHOTS+'/landscape.png'});
  }
  await controls.getByRole('button',{name:'Enter vehicle'}).tap();
  await advance();
  expect((await read()).interaction.mounted).toBe('parked:6');
  const currentCar=()=>read().then(state=>state.driving.find(car=>car.id==='parked:6'));
  const yaw=q=>2*Math.atan2(q.y,q.w);
  const initialYaw=yaw((await currentCar()).pose.rotation);
  await press(await center(controls.getByRole('img',{name:'Steering stick'}),1,30),await center(gas,2));
  await advance(9,110);
  const afterTurn=await currentCar();
  expect(Math.abs(afterTurn.yawRate)).toBeGreaterThan(.1);
  expect(Math.abs(Math.sin(yaw(afterTurn.pose.rotation)-initialYaw))).toBeGreaterThan(.035);
  await client.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});
  await expect(gas).not.toHaveAttribute('data-held');
  const afterCancel=Math.hypot((await currentCar()).vx,(await currentCar()).vz);
  await advance(5);
  expect(Math.hypot((await currentCar()).vx,(await currentCar()).vz)).toBeLessThan(afterCancel);
  expect(errors).toEqual([]);
});

test('F064 touch opens and exits an actual interior in portrait',async({page})=>{
  test.setTimeout(60000);
  await page.setViewportSize({width:390,height:844});
  await page.emulateMedia({reducedMotion:'reduce'});
  const {advance,read,status,errors}=await setup(page,'start=door-marina');
  const controls=page.getByRole('region',{name:'Touch controls'});
  const map=await page.locator('.game-minimap-shell').boundingBox();
  const pause=page.getByRole('button',{name:'Pause game'});
  const box=await pause.boundingBox();
  expect(map.y).toBeLessThan(35);
  expect(map.x+map.width).toBeLessThan(box.x);
  await controls.getByRole('button',{name:'Enter Marina office'}).tap();
  await advance(3);
  await expect(page.locator('.interior-location')).toHaveText('Marina office');
  await expect(status).toHaveAttribute('data-state','running');
  if (process.env.OPENVICE_TOUCH_SHOTS) {
    await expect.poll(async()=>{ await advance(1);return (await read()).playerArt.state; }).toBe('ready');
    await page.screenshot({path:process.env.OPENVICE_TOUCH_SHOTS+'/portrait.png'});
  }
  await pause.tap();
  await expect(page.getByRole('dialog',{name:'Paused'})).toBeVisible();
  await page.getByRole('button',{name:'Resume'}).tap();
  await controls.getByRole('button',{name:'Exit Marina office'}).tap();
  await advance(3);
  await expect(page.locator('.interior-location')).toHaveCount(0);
  await expect(status).toHaveAttribute('data-state','running');
  await advance(4);
  expect((await read()).world.worldId).toBe('main-exterior');
  await expect(controls).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('phone toggles fullscreen, keeps the stick inset and selects or dismisses the loadout',async({page})=>{
  test.setTimeout(60_000);
  const {advance,read,errors}=await setup(page,'start=props');
  const controls=page.getByRole('region',{name:'Touch controls'});
  const stick=await controls.getByRole('img',{name:'Movement stick'}).boundingBox();
  expect(stick.x).toBeGreaterThanOrEqual(18);
  expect(page.viewportSize().height-stick.y-stick.height).toBeGreaterThanOrEqual(18);
  // Owner Pixel 10a feedback: right-side buttons need a thumb margin from
  // both the right and the bottom edge, like the inset stick already had.
  const sprint=await controls.getByRole('button',{name:'Sprint'}).boundingBox();
  expect(page.viewportSize().width-sprint.x-sprint.width).toBeGreaterThanOrEqual(24);
  expect(page.viewportSize().height-sprint.y-sprint.height).toBeGreaterThanOrEqual(28);

  const enter=page.getByRole('button',{name:'Enter fullscreen'});
  const exit=page.getByRole('button',{name:'Exit fullscreen'});
  await enter.tap();
  await expect(exit).toHaveAttribute('aria-pressed','true');
  await expect.poll(()=>page.evaluate(()=>document.fullscreenElement?.id)).toBe('world-view');
  await exit.tap();
  await expect(enter).toHaveAttribute('aria-pressed','false');
  await expect.poll(()=>page.evaluate(()=>document.fullscreenElement)).toBeNull();

  const weaponButton=controls.getByRole('button',{name:'Open weapon wheel'});
  const wheel=page.getByRole('dialog',{name:'Weapon wheel'});
  await weaponButton.tap();
  await expect(wheel).toBeVisible();
  await wheel.getByRole('button',{name:'Snowball'}).tap();
  await expect(wheel).not.toBeVisible();
  await advance();
  expect((await read()).combat).toMatchObject({slot:'snowball',launches:0});
  await page.touchscreen.tap(420,200);
  await advance(2);
  expect((await read()).combat).toMatchObject({slot:'snowball',launches:0});

  await weaponButton.tap();
  await wheel.getByRole('button',{name:'Close weapon wheel'}).tap();
  await expect(wheel).not.toBeVisible();
  await advance();
  expect((await read()).combat).toMatchObject({slot:'snowball',launches:0});
  expect(errors).toEqual([]);
});

test('phone without the fullscreen API still has a working pause menu',async({page})=>{
  await page.addInitScript(()=>Object.defineProperty(document,'fullscreenEnabled',{value:false}));
  await setup(page,'start=props');
  await expect(page.getByRole('button',{name:'Enter fullscreen'})).toHaveCount(0);
  await page.getByRole('button',{name:'Pause game'}).tap();
  await expect(page.getByRole('dialog',{name:'Paused'})).toBeVisible();
});

test('Phone close zoom uses a held pointer and restores the calibrated camera on release or cancellation', async ({page}) => {
  const {advance,read}=await setup(page,'start=parking&camera=calibrated');
  const zoom=page.getByRole('button',{name:'Hold to zoom in'});
  const client=await page.context().newCDPSession(page);
  expect((await read()).camera.zoomPercent).toBe(160);
  const point=await center(zoom);
  for (const type of ['touchEnd','touchCancel']) {
    await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});
    await expect(zoom).toHaveAttribute('data-held','true');
    await advance(12);
    expect((await read()).camera.zoomPercent).toBe(275);
    await client.send('Input.dispatchTouchEvent',{type,touchPoints:[]});
    await expect(zoom).not.toHaveAttribute('data-held','true');
    await advance(18);
    expect((await read()).camera.zoomPercent).toBe(160);
  }
  await page.getByRole('button',{name:'Enter vehicle'}).tap();
  await advance(18);
  expect((await read()).interaction.mounted).toBe('parked:6');
  expect((await read()).camera.zoomPercent).toBe(125);
});

test('phone camera buttons hold-orbit the view on foot and in a car, beside the stick',async({page})=>{
  test.setTimeout(120_000);
  const {advance,read,errors}=await setup(page,'start=parking&camera=calibrated');
  const controls=page.getByRole('region',{name:'Touch controls'});
  const left=controls.getByRole('button',{name:'Hold to turn camera left'});
  const right=controls.getByRole('button',{name:'Hold to turn camera right'});
  await expect(left).toBeVisible();
  await expect(right).toBeVisible();
  const client=await page.context().newCDPSession(page);
  const press=async(...points)=>client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:points});
  const release=async()=>client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  const orbitAngle=async()=>(await read()).camera.yaw;
  const wrap=angle=>Math.atan2(Math.sin(angle),Math.cos(angle));
  // Fixed steps wait for streaming; orbit only counts once they run.
  await expect.poll(async()=>{ await advance(2); return (await read()).physics.steps; },
    {timeout:60_000}).toBeGreaterThan(60);
  const start=await orbitAngle();
  // Right button: view turns right, so the camera position orbits left.
  await press(await center(right));
  await expect(right).toHaveAttribute('data-held','true');
  await advance(5);
  await release();
  await expect(right).not.toHaveAttribute('data-held');
  await advance(4);
  const turnedRight=wrap(await orbitAngle()-start);
  expect(turnedRight).toBeLessThan(-.3);
  // Released: offset holds instead of snapping back north.
  const held=await orbitAngle();
  await advance(3);
  expect(Math.abs(wrap(await orbitAngle()-held))).toBeLessThan(.03);
  // Both buttons together cancel; cancellation releases both pointers.
  await press(await center(left,1),await center(right,2));
  await advance(3);
  await client.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});
  await expect(left).not.toHaveAttribute('data-held');
  await expect(right).not.toHaveAttribute('data-held');
  await advance(3);
  expect(Math.abs(wrap(await orbitAngle()-held))).toBeLessThan(.05);
  // Driving keeps the buttons; orbit rides on the vehicle heading.
  await press(await center(controls.getByRole('button',{name:'Enter vehicle'})));
  await release();
  await advance(4);
  expect((await read()).interaction.mounted).toBe('parked:6');
  await expect(right).toBeVisible();
  const driveStart=await orbitAngle();
  await press(await center(right));
  await advance(5);
  await release();
  await advance(4);
  expect(Math.abs(wrap(await orbitAngle()-driveStart))).toBeGreaterThan(.25);
  await press(await center(controls.getByRole('button',{name:'Exit vehicle'})));
  await release();
  await advance(4);
  expect((await read()).interaction.mounted).toBeNull();
  // Left button reverses; stick keeps its own pointer meanwhile.
  const stick=controls.getByRole('img',{name:'Movement stick'});
  const before=(await read()).player.pose.position;
  const footStart=await orbitAngle();
  await press(await center(stick,1,0,-30),await center(left,2));
  await advance(5);
  await release();
  await advance(4);
  expect(wrap(await orbitAngle()-footStart)).toBeGreaterThan(.3);
  const after=(await read()).player.pose.position;
  expect(Math.hypot(after.x-before.x,after.z-before.z)).toBeGreaterThan(.5);
  expect(errors).toEqual([]);
});

test('phone aim toggle, hold fire, reload and snowball work on foot only',async({page})=>{
  test.setTimeout(120_000);
  const {advance,read,errors}=await setup(page,'start=parking&camera=calibrated');
  const controls=page.getByRole('region',{name:'Touch controls'});
  const aim=controls.getByRole('button',{name:'Toggle aim'});
  const fire=controls.getByRole('button',{name:'Hold to fire'});
  const reload=controls.getByRole('button',{name:'Reload pistol'});
  await expect(fire).toBeHidden();
  await expect.poll(async()=>{ await advance(2); return (await read()).physics.steps; },
    {timeout:60_000}).toBeGreaterThan(60);
  const client=await page.context().newCDPSession(page);
  const press=async(...points)=>client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:points});
  const release=async()=>client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  const tapButton=async(button)=>{ await press(await center(button)); await release(); };
  const wheel=page.getByRole('dialog',{name:'Weapon wheel'});
  await controls.getByRole('button',{name:'Open weapon wheel'}).tap();
  await wheel.getByRole('button',{name:'Pistol'}).tap();
  await advance(2);
  expect((await read()).combat).toMatchObject({slot:'pistol',ammo:12});
  await expect(aim).toBeVisible();
  await expect(fire).toBeVisible();
  await expect(reload).toBeVisible();
  await expect(reload).toBeDisabled();
  await expect(page.locator('.combat-reticle')).toBeVisible();
  // Ammo sits in the top-right column, clear of the action cluster.
  const ammo=await page.locator('.combat-ammo').boundingBox();
  const sprint=await controls.getByRole('button',{name:'Sprint'}).boundingBox();
  expect(ammo.y+ammo.height).toBeLessThan(sprint.y);
  // Aim toggles on and stays on while the thumb moves to Fire.
  await tapButton(aim);
  await expect(aim).toHaveAttribute('aria-pressed','true');
  await advance(2);
  expect((await read()).combat.aiming).toBe(true);
  expect((await read()).touch.aim).toBe(true);
  await expect(page.locator('.combat-reticle')).toHaveClass(/is-aiming/);
  // Holding Fire repeats at the pistol pace, aimed along the camera.
  await press(await center(fire));
  await expect(fire).toHaveAttribute('data-held','true');
  await advance(4);
  await release();
  await advance(1);
  const shot=(await read()).combat;
  expect(shot.launches).toBeGreaterThanOrEqual(2);
  expect(shot.ammo).toBeLessThan(12);
  expect(shot.last).toMatchObject({slot:'pistol',aimed:true});
  const yaw=(await read()).camera.yaw;
  const diff=Math.atan2(Math.sin(shot.last.heading-(yaw+Math.PI)),Math.cos(shot.last.heading-(yaw+Math.PI)));
  expect(Math.abs(diff)).toBeLessThan(.65);
  // Manual reload starts and locks the button while cycling.
  await expect(reload).toBeEnabled();
  await tapButton(reload);
  await advance(2);
  expect((await read()).combat.reloading).toBe(true);
  await expect(reload).toBeDisabled();
  await tapButton(aim);
  await expect(aim).toHaveAttribute('aria-pressed','false');
  await advance(2);
  expect((await read()).combat.aiming).toBe(false);
  // Snowball: Fire throws, no Aim/Reload row entries.
  await controls.getByRole('button',{name:'Open weapon wheel'}).tap();
  await wheel.getByRole('button',{name:'Snowball'}).tap();
  await advance(2);
  await expect(fire).toBeVisible();
  await expect(aim).toBeHidden();
  await expect(reload).toBeHidden();
  const launches=(await read()).combat.launches;
  await press(await center(fire));
  await advance(3);
  await release();
  await advance(1);
  expect((await read()).combat.launches).toBeGreaterThan(launches);
  expect((await read()).combat.last.slot).toBe('snowball');
  // In a car the weapon row hides; back on foot it returns.
  await tapButton(controls.getByRole('button',{name:'Enter vehicle'}));
  await advance(4);
  expect((await read()).interaction.mounted).toBe('parked:6');
  await expect(fire).toBeHidden();
  await tapButton(controls.getByRole('button',{name:'Exit vehicle'}));
  await advance(4);
  expect((await read()).interaction.mounted).toBeNull();
  await expect(fire).toBeVisible();
  expect(errors).toEqual([]);
});

test('F149 touch boards the helicopter and flies with the Lift row', async ({page}) => {
  test.setTimeout(110000);
  const {advance, read, errors} = await setup(page, 'start=helicopter');
  const controls = page.getByRole('region', {name: 'Touch controls'});
  await advance(2);
  await expect(controls.getByRole('button', {name: 'Enter helicopter'}))
    .toBeVisible();
  await controls.getByRole('button', {name: 'Enter helicopter'}).tap();
  await advance(2);
  expect((await read()).interaction.mounted).toBe('air:helicopter');
  await expect(controls).toHaveAttribute('data-mode', 'flight');
  const liftUp = controls.getByRole('button', {name: 'Hold to lift up'});
  const liftDown = controls.getByRole('button', {name: 'Hold to lift down'});
  await expect(liftUp).toBeVisible();
  await expect(controls.getByRole('button', {name: 'Forward'})).toBeVisible();
  const client = await page.context().newCDPSession(page);
  const press = async point =>
    client.send('Input.dispatchTouchEvent', {type: 'touchStart', touchPoints: [point]});
  const release = async () =>
    client.send('Input.dispatchTouchEvent', {type: 'touchEnd', touchPoints: []});
  const groundY = (await read()).aircraft[0].y;
  await press(await center(liftUp));
  await advance(24, 100);
  await release();
  expect((await read()).aircraft[0].y).toBeGreaterThan(groundY + 3);
  await press(await center(liftDown));
  for (let i = 0; i < 12 && !(await read()).aircraft[0].grounded; i++)
    await advance(8, 100);
  await release();
  expect((await read()).aircraft[0].grounded).toBe(true);
  await controls.getByRole('button', {name: 'Exit vehicle'}).tap();
  await advance(2);
  expect((await read()).interaction.mounted).toBeNull();
  await expect(controls).toHaveAttribute('data-mode', 'walk');
  expect(errors).toEqual([]);
});
