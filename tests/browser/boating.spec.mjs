import { test, expect } from '@playwright/test';

for (const missingModel of [false,true]) test(`F031 dock boarding, water travel and safe return${missingModel?' with fallback boat':''}`, async ({page}) => {
  test.setTimeout(120_000);
  await page.setViewportSize({width:800,height:640});
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  if(missingModel) await page.route('**/small-fishing-boat-4ac0e3.glb',route=>route.abort());
  await page.addInitScript(()=> {
    let time=0,next=0;
    const pending=new Map();
    window.requestAnimationFrame=callback=>{pending.set(++next,callback);return next;};
    window.cancelAnimationFrame=id=>pending.delete(id);
    window.boatFrames=(n,codes=[],frameMs=1000/30)=>{
      for(const code of codes) window.dispatchEvent(new KeyboardEvent('keydown',{code,bubbles:true}));
      for(let f=0;f<n;f++) {
        time+=frameMs;
        const callbacks=[...pending.values()];pending.clear();
        for(const callback of callbacks) callback(time);
      }
      for(const code of codes) window.dispatchEvent(new KeyboardEvent('keyup',{code,bubbles:true}));
    };
  });
  const read=()=>page.locator('#scene-diagnostics').evaluate(out=>JSON.parse(out.textContent));
  const advance=(n,...codes)=>page.evaluate(([n,codes])=>window.boatFrames(n,codes),[n,codes]);
  const status=page.locator('#scene-status');
  await page.goto('/?inspect=1&start=boat&backend=webgl2&quality=high');
  await expect(status).toHaveAttribute('data-state',/^(running|failed)$/);
  if(await status.getAttribute('data-state')==='failed') test.skip(!await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2'))),'No usable WebGL 2 context.');
  await expect(status).toHaveAttribute('data-state','running');
  await advance(4);
  await expect.poll(async()=> { await advance(1); return (await read()).scenery.models['small-fishing-boat-4ac0e3']; }).toBe(missingModel?'unavailable':'ready');
  if(missingModel) expect((await read()).scenery.fallbackPieces).toBeGreaterThan(0);
  else expect((await read()).scenery.placed).toContain('boat:marina');
  await expect(page.locator('#vehicle-hint')).toContainText('Board boat');
  await advance(2,'KeyE');
  let state=await read();
  expect(state.interaction.mounted).toBe('boat:marina');
  expect(state.boating.occupants).toEqual({driver:'player'});
  expect(state.physics.characters).toBe(0);
  const origin={...state.boating.pose.position};
  await advance(2,'KeyE');
  state=await read();
  expect(state.interaction.mounted).toBeNull();
  expect(state.player.groundSurface).toBe('wood');
  expect(state.physics.characters).toBe(1);
  await advance(2,'KeyE');
  await advance(60,'KeyW');
  const launched=await read();
  expect(launched.boating.vz).toBeLessThan(-3);
  expect(launched.boating.pose.position.z).toBeLessThan(origin.z-3);
  const travelTile=launched.world.playerTile.id;
  expect(launched.streaming.tiles.find(tile=>tile.id===travelTile)?.protected).toBe(true);
  await advance(30);
  const coast=await read();
  expect(coast.boating.vz).toBeLessThan(-2);
  expect(coast.boating.pose.position.z).toBeLessThan(launched.boating.pose.position.z-2);
  await advance(2,'KeyE');
  expect((await read()).interaction.mounted).toBe('boat:marina');
  expect((await read()).interaction.noSafeExit).toBe(true);
  await page.getByLabel('Graphics quality').selectOption('low');
  await page.getByLabel('Graphics quality').blur();
  // Feedback helm returns along the same water corridor using real reverse thrust.
  for(let i=0;i<420;i++) {
    state=await read();
    if(state.boating.dockable) break;
    const p=state.boating.pose.position;
    const desired=Math.max(-2,Math.min(2,(p.z-origin.z)*1.1));
    await advance(1, -state.boating.vz < desired ? 'KeyW':'KeyS');
  }
  state=await read();
  expect(state.boating.dockable).toBe(true);
  await advance(2,'KeyE');
  state=await read();
  expect(state.interaction.mounted).toBeNull();
  expect(state.player.groundSurface).toBe('wood');
  await advance(2,'KeyE');
  expect((await read()).interaction.mounted).toBe('boat:marina');
  // Turn under thrust: facing changes before lateral momentum catches up.
  await advance(55,'KeyW','KeyD');
  state=await read();
  expect(Math.abs(state.boating.yawRate)).toBeGreaterThan(.1);
  expect(Math.abs(state.camera.yaw)).toBeGreaterThan(.1);
  expect(state.boating.pose.position.y).toBeCloseTo(origin.y,5);
  await page.screenshot({path:`/tmp/openvice-f031-${missingModel?'fallback':'model'}.png`});
  await page.getByRole('button',{name:'Stop scene'}).click();
  await expect(status).toHaveAttribute('data-state','stopped');
  state=await read();
  expect(state.boating).toBeNull();
  expect(state.physics.colliders).toBe(0);
  expect(state.gpuBytes).toBe(0);
  await page.getByRole('button',{name:'Start scene'}).click();
  await expect(status).toHaveAttribute('data-state','running');
  await advance(4);
  state=await read();
  expect(state.interaction.mounted).toBeNull();
  expect(state.boating.pose.position).toEqual(origin);
  if (!missingModel) {
    // Walk the actual deck and quay, around the marina office, then return.
    const walk = async (axis, target, key, increasing) => {
      for (let i=0;i<180;i++) {
        const p=(await read()).player.pose.position[axis];
        if (increasing ? p>=target : p<=target) return;
        // Batch walking at eight rendered frames per second; retain every
        // 60 Hz physics step and collision gate while reducing software draws.
        await page.evaluate(key=>window.boatFrames(1,[key],1000/8),key);
      }
      throw new Error(`Walking route blocked at ${axis}=${target}`);
    };
    await walk('x',313.3,'KeyD',true);
    await walk('z',-215.7,'KeyS',true);
    await walk('x',300,'KeyA',false);
    await walk('z',-150,'KeyS',true);
    state=await read();
    expect(state.boating).toBeNull();
    expect(state.scenery.placed).not.toContain('boat:marina');
    await walk('z',-215.7,'KeyW',false);
    await walk('x',313.3,'KeyD',true);
    await walk('z',origin.z,'KeyW',false);
    await walk('x',308.4,'KeyA',false);
    await advance(4);
    state=await read();
    expect(state.boating.pose.position).toEqual(origin);
    expect(state.boating.occupants).toEqual({});
    await expect(page.locator('#vehicle-hint')).toContainText('Board boat');
  }
  expect(errors).toEqual([]);
});
