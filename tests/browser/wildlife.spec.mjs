import { test, expect } from '@playwright/test';

async function openWildlife(page) {
  await page.setViewportSize({width:980,height:680});
  await page.goto('/?inspect=1&start=wildlife&backend=webgl2&quality=balanced');
  const status=page.locator('#scene-status');
  await expect(status).toHaveAttribute('data-state',/^(running|failed)$/);
  if(await status.getAttribute('data-state')==='failed') {
    test.skip(!await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2'))),'No usable WebGL 2 context.');
  }
  await expect(status).toHaveAttribute('data-state','running');
  const snapshot=()=>page.locator('#scene-diagnostics').evaluate(out=>JSON.parse(out.textContent));
  return {status,snapshot};
}

test('F047 approved crab and crocodile clips animate on the existing island and clean up on stop',async({page})=>{
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  const {status,snapshot}=await openWildlife(page);
  await expect.poll(async()=>(await snapshot()).wildlife.art.models,{timeout:12_000})
    .toEqual({'shore-crab':'ready',lifeguard:'ready',crocodile:'ready'});
  const before=await snapshot();
  const byId=(data,id)=>data.wildlife.live.find(a=>a.id===id);
  expect(before.wildlife.live.map(a=>a.id)).toEqual(['shore-crab','lifeguard','crocodile']);
  const motion=()=>snapshot().then(s=>s.wildlife.art.rigs.map(({clip})=>clip));
  await expect.poll(motion).toEqual(['Walk Sideways','Walk','Walk']);
  await expect.poll(async()=>byId(await snapshot(),'shore-crab').x).toBeGreaterThan(byId(before,'shore-crab').x+.35);
  expect(byId(await snapshot(),'crocodile').x).toBeGreaterThan(byId(before,'crocodile').x+.2);
  expect(before.physics.characters).toBe(1);
  expect(before.physics.bodies).toBe(before.terrainTiles+before.parkedHullCount+before.shorelineBarrierCount+before.interactiveProps.length+5);
  if(process.env.OPENVICE_CAPTURE_WILDLIFE){
    await page.locator('#developer-menu').evaluate(menu=>{menu.open=false;});
    await page.screenshot({path:'/tmp/OpenVice-F047-Wildlife.png'});
    await page.locator('#developer-menu').evaluate(menu=>{menu.open=true;});
  }
  await page.getByRole('button',{name:'Stop scene'}).click();
  await expect(status).toHaveAttribute('data-state','stopped');
  const stopped=await snapshot();
  expect(stopped.wildlife.live).toEqual([]);
  expect(stopped.wildlife.art).toEqual({models:{},rigs:[]});
  expect(stopped.physics.bodies).toBe(0);
  expect(stopped.gpuBytes).toBe(0);
  expect(errors).toEqual([]);
});

test('F047 missing optional wildlife art does not stop the island or the other animal',async({page})=>{
  await page.route('**/crocodile-base.glb',route=>route.abort());
  const {snapshot}=await openWildlife(page);
  await expect.poll(async()=>(await snapshot()).wildlife.art.models,{timeout:10_000})
    .toEqual({'shore-crab':'ready',crocodile:'unavailable'});
  const s=await snapshot();
  expect(s.wildlife.art.rigs.map(a=>a.id)).toEqual(['shore-crab']);
  expect(s.player.locomotion).toBe('walking');
  await expect.poll(async()=>(await snapshot()).frames).toBeGreaterThan(s.frames);
});
