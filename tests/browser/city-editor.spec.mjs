import { test, expect } from '@playwright/test';
import { createIslandDraft, applyBrush } from '../../src/editor/map.ts';

const button=(page,name)=>page.getByRole('button',{name,exact:true});
async function enter(page,backend='webgl2'){
  await page.setViewportSize({width:1280,height:800});
  await page.goto('/?inspect=1&quality=balanced'+(backend==='webgl2'?'&backend=webgl2':''));
  await expect(page.locator('#scene-status')).toHaveAttribute('data-state','running',{timeout:60000});
  await page.keyboard.press('Escape');
  await button(page,'Exit').click();
  await expect(button(page,'Map editor')).toHaveCount(0);await expect(button(page,'Play custom map')).toHaveCount(0);
  await button(page,'City editor (3D)').click();
}
test('F134 real editor: create, 3D camera, ghost, tool ownership, undo, save, reopen and dispose',async({page})=>{
  test.setTimeout(120000);
  const errors=[],models=[];page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.url().includes('single-storey-ranch-house')&&r.ok())models.push(r.url());});
  await page.addInitScript(()=>localStorage.setItem('openvice.progress','sentinel'));
  await enter(page);
  await page.getByLabel('New city name').fill('F134 Bay');await button(page,'Create city').click();
  const root=page.getByRole('region',{name:'OpenVice 3D city editor'}),c=page.getByLabel('City 3D viewport');
  await expect(c).toBeVisible({timeout:60000});await expect(root).toHaveAttribute('data-revision','1');
  const box=await c.boundingBox(),x=box.x+box.width/2,y=box.y+box.height/2;
  const before=await c.getAttribute('data-camera');
  await page.mouse.move(x,y);await page.mouse.down({button:'right'});await page.mouse.move(x+30,y-20);await page.mouse.up({button:'right'});
  await expect(c).not.toHaveAttribute('data-camera',before);await button(page,'Top down').click();
  await button(page,'Terrain').click();await button(page,'Add land').click();const landBox=await c.boundingBox();await page.mouse.click(landBox.x+landBox.width/2,landBox.y+landBox.height/2);
  await expect(c).toHaveAttribute('data-tiles','4',{timeout:30000});await expect(root).toHaveAttribute('data-revision','2');
  await page.mouse.move(x,y);await page.mouse.wheel(0,-1100);await button(page,'← Tools').click();await button(page,'Objects').click();await button(page,'Ranch house (legacy)').click();
  const placeBox=await c.boundingBox(),px=placeBox.x+placeBox.width/2,py=placeBox.y+placeBox.height/2;
  await expect.poll(async()=>{await page.mouse.move(px,py);await page.mouse.move(px+1,py+1);return root.getAttribute('data-ghost');},{timeout:20000}).toBe('valid');
  await page.mouse.click(px+1,py+1);await expect(root).toHaveAttribute('data-placements','1');
  await expect(c).toHaveAttribute('data-assets','1',{timeout:30000});expect(models.length).toBeGreaterThan(0);
  await button(page,'Undo').click();await expect(root).toHaveAttribute('data-placements','0');await button(page,'Redo').click();await expect(root).toHaveAttribute('data-placements','1');
  await button(page,'Cancel / Esc').click();await button(page,'Preview').click();await expect(button(page,'Return to editor')).toBeVisible();await button(page,'Return to editor').click();
  await page.setViewportSize({width:1040,height:680});await expect(c).toBeVisible();
  await button(page,'Save').click();await button(page,'Main menu').click();
  await expect(c).toHaveCount(0);await button(page,'City editor (3D)').click();await button(page,'F134 Bay · 512 m').click();
  await expect(root).toHaveAttribute('data-placements','1',{timeout:30000});await expect(c).toHaveAttribute('data-assets','1',{timeout:30000});
  await button(page,'Cities').click();await page.getByLabel('New city name').fill('Wide Bay');await page.getByLabel('City size').selectOption('2048');await button(page,'Create city').click();
  await expect(root.locator('.city-editor__info')).toContainText('2048 × 2048 m',{timeout:30000});await button(page,'Overview').click();await expect(c).toHaveAttribute('data-tiles','0',{timeout:30000});
  await button(page,'Main menu').click();await expect(c).toHaveCount(0);
  expect(await page.evaluate(()=>localStorage.getItem('openvice.progress'))).toBe('sentinel');expect(errors).toEqual([]);
});

test('Migrated v1 island keeps roads, vehicles and lasso plants in integrated Play',async({page})=>{
  test.setTimeout(120000);
  const map=createIslandDraft(934);map.name='Legacy Bay';
  for(const x of [-36,0,36])applyBrush(map,{x,z:0},32,'land');
  map.roads.push({kind:'main',points:[{x:-45,z:0},{x:45,z:0}]});
  map.props.push({kind:'house',point:{x:10,z:13},yaw:Math.PI},{kind:'minivan',point:{x:-15,z:7},yaw:Math.PI/2});map.spawn={x:0,z:4};
  map.regions.push({density:3,points:[{x:-36,z:-24},{x:36,z:-24},{x:36,z:-12},{x:-36,z:-12}]});
  await page.addInitScript(map=>{localStorage.setItem('openvice.custom-map.v1',JSON.stringify(map));localStorage.setItem('openvice.progress','sentinel');},map);
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await enter(page);await button(page,'Migrate saved island').click();
  const c=page.getByLabel('City 3D viewport');await expect(c).toHaveAttribute('data-assets','2',{timeout:60000});
  await expect(button(page,'Test map')).toHaveCount(0);
  await expect.poll(async()=>Number((await page.locator('.city-editor__stats').textContent()).match(/(\d+) trees/)?.[1]??0),{timeout:30000}).toBeGreaterThan(0);
  await expect(button(page,'Play')).toBeEnabled();await button(page,'Play').click();
  await expect(page.getByRole('region',{name:'Custom map play'})).toBeVisible({timeout:60000});
  const state=async()=>JSON.parse(await page.locator('#city-play-diagnostics').textContent()||'{}');
  await expect.poll(async()=>(await state()).legacyPlants,{timeout:30000}).toBeGreaterThan(0);
  await expect.poll(async()=>(await state()).drivable??0).toBeGreaterThan(0);
  await page.keyboard.press('F3');await page.getByLabel(/Traffic arrows/).check();await page.keyboard.press('F3');
  await expect.poll(async()=>(await state()).trafficArrowTriangles).toBeGreaterThan(0);
  await page.keyboard.press('F3');await page.getByLabel(/Traffic arrows/).uncheck();await page.keyboard.press('F3');
  await expect.poll(async()=>(await state()).trafficArrowTriangles).toBe(0);
  await button(page,'Back to editor').click();await expect(c).toHaveAttribute('data-assets','2',{timeout:60000});
  await button(page,'Main menu').click();await expect(c).toHaveCount(0);
  await button(page,'Play').click();await button(page,/Original island/).click();await expect(page.locator('#scene-status')).toHaveAttribute('data-state','running',{timeout:60000});
  expect(await page.evaluate(()=>localStorage.getItem('openvice.custom-map.v1'))).toBe(JSON.stringify(map));
  expect(await page.evaluate(()=>localStorage.getItem('openvice.progress'))).toBe('sentinel');expect(errors).toEqual([]);
});

// Native WebGPU remains a separately exercised acceptance gate. On the
// software Chromium executor, even unchanged main renders blank with Dawn
// 'Instance dropped in popErrorScope'; do not treat that as a passing render.
test('F134 native WebGPU editor smoke',async({page})=>{
  test.skip(process.env.OPENVICE_NATIVE_WEBGPU!=='1','Opt in on a working native WebGPU browser.');
  test.setTimeout(120000);
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await enter(page,'default');await button(page,'Create city').click();
  const c=page.getByLabel('City 3D viewport');await expect(c).toBeVisible({timeout:60000});
  await expect(page.locator('.city-editor__stats')).toContainText('WEBGPU');
  await button(page,'Terrain').click();await button(page,'Add land').click();
  const r=await c.boundingBox();await page.mouse.click(r.x+r.width/2,r.y+r.height/2);
  await expect(c).toHaveAttribute('data-tiles','4',{timeout:30000});
  await button(page,'Main menu').click();await expect(c).toHaveCount(0);
  expect(errors).toEqual([]);
});
