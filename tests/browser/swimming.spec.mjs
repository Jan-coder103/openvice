import { test, expect } from '@playwright/test';

async function setup(page,start,missingArt=false) {
  await page.setViewportSize({width:800,height:640});
  if(missingArt)await page.route('**/suburban-resident-a9db9c.glb',route=>route.abort());
  await page.addInitScript(()=>{
    let time=0,next=0;const pending=new Map();
    window.requestAnimationFrame=callback=>{pending.set(++next,callback);return next;};
    window.cancelAnimationFrame=id=>pending.delete(id);
    window.swimFrames=(n,codes=[])=>{
      for(const code of codes)window.dispatchEvent(new KeyboardEvent('keydown',{code,bubbles:true}));
      for(let f=0;f<n;f++){
        time+=1000/8;const callbacks=[...pending.values()];pending.clear();
        for(const callback of callbacks)callback(time);
      }
      for(const code of codes)window.dispatchEvent(new KeyboardEvent('keyup',{code,bubbles:true}));
    };
  });
  await page.goto(`/?inspect=1&start=${start}&backend=webgl2&quality=high&shadows=original`);
  const status=page.locator('#scene-status');
  await expect(status).toHaveAttribute('data-state',/^(running|failed)$/);
  if(await status.getAttribute('data-state')==='failed')test.skip(!await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2'))),'No usable WebGL 2 context.');
  await expect(status).toHaveAttribute('data-state','running');
  const read=()=>page.locator('#scene-diagnostics').evaluate(out=>JSON.parse(out.textContent));
  const advance=(n,...codes)=>page.evaluate(([n,codes])=>window.swimFrames(n,codes),[n,codes]);
  await advance(4);
  return {read,advance,status};
}
for(const missingArt of [false,true])test(`F042 real beach swimming and safe shore return${missingArt?' with fallback':''}`,async({page})=>{
  test.setTimeout(120_000);const errors=[];page.on('pageerror',error=>errors.push(error.message));
  const {read,advance,status}=await setup(page,'beach',missingArt);
  await expect.poll(async()=>{await advance(1);return(await read()).playerArt.state;}).toBe(missingArt?'unavailable':'ready');
  expect((await read()).player.locomotion).toBe('walking');
  for(let i=0;i<50 && (await read()).player.locomotion!=='swimming';i++)await advance(1,'KeyS');
  expect((await read()).player.locomotion).toBe('swimming');
  await advance(16,'KeyS');await advance(16);
  let state=await read();
  expect(state.player.groundSurface).toBe('water');
  expect(state.player.pose.position.y).toBeCloseTo(.35,2);
  expect(state.playerArt.swimming).toBe(true);
  expect(state.playerArt.visible).toBe(true);
  expect(state.physics.characters).toBe(1);
  expect(state.streaming.tiles.find(tile=>tile.id===state.world.playerTile.id)?.protected).toBe(true);
  const origin=state.player.pose.position;
  await advance(8,'KeyS','ShiftLeft');
  state=await read();
  expect(state.player.pose.position.z-origin.z).toBeCloseTo(2,1);
  await page.getByLabel('Graphics quality').selectOption('low');await page.getByLabel('Graphics quality').blur();
  await advance(2);
  expect((await read()).player.locomotion).toBe('swimming');
  await page.screenshot({path:`/tmp/openvice-f042-swim-${missingArt?'fallback':'model'}.png`});
  for(let i=0;i<80 && (await read()).player.locomotion!=='walking';i++)await advance(1,'KeyW');
  await advance(8,'KeyW');
  state=await read();
  expect(state.player.locomotion).toBe('walking');
  expect(state.player.groundSurface).toBe('sand');
  expect(state.playerArt.swimming).toBe(false);
  expect(state.physics.characters).toBe(1);
  await page.getByRole('button',{name:'Stop scene'}).click();await expect(status).toHaveAttribute('data-state','stopped');
  state=await read();expect(state.physics.bodies).toBe(0);expect(state.gpuBytes).toBe(0);
  await page.getByRole('button',{name:'Start scene'}).click();await expect(status).toHaveAttribute('data-state','running');
  await advance(4);expect((await read()).player.locomotion).toBe('walking');
  expect(errors).toEqual([]);
});
test('F042 moving boat refusal, slow open-water exit, swimming and reboarding preserve the same boat',async({page})=>{
  test.setTimeout(120_000);const errors=[];page.on('pageerror',error=>errors.push(error.message));
  const {read,advance,status}=await setup(page,'boat');
  // Scene startup can precede the collision-ready fixed step by several frames.
  await expect.poll(async()=>{
    await advance(1);
    const state=await read();
    return !state.streaming.waitingForCollision && state.boating?.dockable === true;
  }).toBe(true);
  await advance(1,'KeyE');expect((await read()).interaction.mounted).toBe('boat:marina');
  await advance(20,'KeyW');await advance(1,'KeyE');
  let state=await read();expect(state.interaction.mounted).toBe('boat:marina');expect(state.interaction.noSafeExit).toBe(true);
  for(let i=0;i<150;i++){
    state=await read();if(Math.hypot(state.boating.vx,state.boating.vz)<.25)break;
    await advance(1,state.boating.vz<0?'KeyS':'KeyW');
  }
  state=await read();expect(Math.hypot(state.boating.vx,state.boating.vz)).toBeLessThan(.45);
  expect(state.boating.dockable).toBe(false);
  await advance(1,'KeyE');state=await read();
  expect(state.interaction.mounted).toBeNull();expect(state.player.locomotion).toBe('swimming');
  expect(state.player.groundSurface).toBe('water');expect(state.boating.occupants).toEqual({});
  expect(state.physics.characters).toBe(1);
  const position=state.boating.pose.position;
  await expect(page.locator('#vehicle-hint')).toContainText('Board boat');
  await advance(1,'KeyE');state=await read();
  expect(state.interaction.mounted).toBe('boat:marina');expect(state.physics.characters).toBe(0);
  await advance(1,'KeyE');await advance(12,'KeyA');
  state=await read();expect(state.player.locomotion).toBe('swimming');
  expect(state.boating.pose.position).toEqual(position);
  await page.screenshot({path:'/tmp/openvice-f042-boat-exit.png'});
  await page.getByRole('button',{name:'Stop scene'}).click();await expect(status).toHaveAttribute('data-state','stopped');
  state=await read();expect(state.boating).toBeNull();expect(state.physics.bodies).toBe(0);expect(state.gpuBytes).toBe(0);
  expect(errors).toEqual([]);
});
