import {test,expect} from '@playwright/test';

for(const missing of [false,true])test(`F043 sport bike ${missing?'fallback':'model'} driving, safe transfers and cleanup`,async({page},testInfo)=>{
  test.setTimeout(120_000);
  await page.setViewportSize({width:900,height:640});
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  if(missing)await page.route('**/codex-sport-motorbike.glb',route=>route.abort());
  if(missing)await page.route('**/suburban-resident-a9db9c.glb',route=>route.abort());
  await page.addInitScript(()=>{
    let next=0,time=0;const pending=new Map();
    window.requestAnimationFrame=callback=>{pending.set(++next,callback);return next;};
    window.cancelAnimationFrame=key=>pending.delete(key);
    window.feedBike=(frames,codes)=>{
      for(const code of codes)window.dispatchEvent(new KeyboardEvent('keydown',{code,bubbles:true}));
      for(let i=0;i<frames;i++){
        time+=1000/30;const callbacks=[...pending.values()];pending.clear();
        for(const callback of callbacks)callback(time);
      }
      for(const code of codes)window.dispatchEvent(new KeyboardEvent('keyup',{code,bubbles:true}));
    };
  });
  const advance=(n,...codes)=>page.evaluate(([n,codes])=>window.feedBike(n,codes),[n,codes]);
  const snap=()=>page.locator('#scene-diagnostics').evaluate(out=>JSON.parse(out.textContent));
  await page.goto('/?inspect=1&start=motorcycle&backend=webgl2&quality=low');
  const status=page.locator('#scene-status');
  await expect(status).toHaveAttribute('data-state',/^(running|failed)$/);
  if(await status.getAttribute('data-state')==='failed')test.skip(!await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2'))),'WebGL 2 unavailable on this host.');
  await expect(status).toHaveAttribute('data-state','running');
  const renderer=await page.locator('#world-view canvas').evaluate(canvas=>{
    const gl=canvas.getContext('webgl2');
    const debug=gl?.getExtension('WEBGL_debug_renderer_info');
    return gl ? gl.getParameter(debug?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER) : null;
  });
  await testInfo.attach('backend-evidence',{body:JSON.stringify({browser:page.context().browser().version(),
    backend:(await snap()).backend,renderer}),contentType:'application/json'});
  await expect.poll(async()=>{await advance(1);return (await snap()).scenery.models['codex-sport-motorbike'];}).toBe(missing?'unavailable':'ready');
  await expect.poll(async()=>{await advance(1);return (await snap()).playerArt.state;}).toBe(missing?'unavailable':'ready');
  await advance(2,'KeyE');
  let s=await snap();expect(s.interaction.mounted).toBe('parked:11');expect(s.physics.characters).toBe(0);
  await advance(18);s=await snap();
  expect(s.playerArt).toMatchObject({visible:true,transfer:null});
  const bike=s=>s.driving.find(b=>b.id==='parked:11');
  const speed=s=>Math.hypot(bike(s).vx,bike(s).vz);
  const start=bike(s).pose.position,tile=s.world.playerTile.id;
  await page.screenshot({path:testInfo.outputPath('mounted-bike.png')});
  await advance(48,'KeyW');s=await snap();
  expect(speed(s)).toBeGreaterThan(5);
  expect(Math.hypot(bike(s).pose.position.x-start.x,bike(s).pose.position.z-start.z)).toBeGreaterThan(5);
  expect(s.world.playerTile.id).not.toBe(tile);
  expect(s.streaming.tiles.find(t=>t.id===tile)?.protected).toBe(true);
  await advance(2,'KeyE');expect((await snap()).interaction.mounted).toBe('parked:11');
  await advance(6,'KeyW','KeyA');s=await snap();
  expect(Math.abs(bike(s).lean)).toBeGreaterThan(.03);
  expect(s.playerArt.visible).toBe(true);
  await page.screenshot({path:testInfo.outputPath('riding-bike.png')});
  for(let i=0;i<100 && speed(s)>.6;i++){await advance(1,'KeyS');s=await snap();}
  expect(speed(s)).toBeLessThan(.85);
  await advance(2,'KeyE');s=await snap();
  expect(s.interaction.mounted).toBeNull();expect(s.physics.characters).toBe(1);
  expect(s.player.groundSurface).not.toBe('water');
  await advance(2,'KeyE');expect((await snap()).interaction.mounted).toBe('parked:11');
  await page.getByRole('button',{name:'Stop scene'}).click();
  await expect(status).toHaveAttribute('data-state','stopped');s=await snap();
  expect(s.driving).toEqual([]);expect(s.physics.bodies).toBe(0);expect(s.physics.colliders).toBe(0);expect(s.gpuBytes).toBe(0);
  await page.getByRole('button',{name:'Start scene'}).click();await expect(status).toHaveAttribute('data-state','running');
  await advance(4);s=await snap();expect(s.driving).toEqual([]);expect(s.interaction.mounted).toBeNull();
  expect(s.parked.find(b=>b.id==='parked:11')?.occupants).toEqual({});
  await page.getByRole('button',{name:'Stop scene'}).click();
  expect(errors).toEqual([]);
});
