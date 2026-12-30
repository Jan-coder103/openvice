import { test, expect } from '@playwright/test';
import { createCity, cityJSON, cityTilesPerSide } from '../../src/editor/city.ts';
const button=(page,name)=>page.getByRole('button',{name,exact:true});
const P=(x,z)=>({x,z});
function fixture(wet=false){
  const doc=createCity(512,wet?'Bridge Bay':'Road Bay',136,wet?'city-bridge-browser':'city-roads-browser');
  for(let tz=0;tz<cityTilesPerSide(doc);tz++)for(let tx=0;tx<cityTilesPerSide(doc);tx++){
    const surfaces=[];
    for(let z=0;z<16;z++)for(let x=0;x<16;x++){
      const wx=(tx*16+x+.5)*4-256,wz=(tz*16+z+.5)*4-256;
      const v=Math.abs(wx)<116&&Math.abs(wz)<112&&(!wet||Math.abs(wx)>22)?2:0;
      if(surfaces.at(-2)===v)surfaces[surfaces.length-1]++;else surfaces.push(v,1);
    }
    if(surfaces.some((n,i)=>i%2===0&&n!==0))doc.tiles.push({tx,tz,surfaces,heights:Array(289).fill(.25)});
  }
  return doc;
}
async function enter(page,doc){
  await page.setViewportSize({width:1440,height:900});
  await page.goto('/?inspect=1&quality=balanced&backend=webgl2');
  await expect(page.locator('#scene-status')).toHaveAttribute('data-state','running',{timeout:60000});
  await page.keyboard.press('Escape');await button(page,'Exit').click();await button(page,'City editor (3D)').click();
  await page.getByLabel('City JSON file').setInputFiles({name:'road.city.json',mimeType:'application/json',buffer:Buffer.from(cityJSON(doc))});
  const c=page.getByLabel('City 3D viewport');await ready(c);await button(page,'Top down').click();await button(page,'Roads').click();return c;
}
async function ready(c){await expect(c).toHaveAttribute('data-terrain-ready','true',{timeout:30000});}
async function screen(c,p){
  const b=await c.boundingBox(),cam=JSON.parse(await c.getAttribute('data-camera'));
  const span=cam.distance*2*Math.tan(24*Math.PI/180)/b.height;
  return {x:b.x+b.width/2+(p.x-cam.x)/span,y:b.y+b.height/2+(p.z-cam.z)/span};
}
async function click(page,c,p){const q=await screen(c,p);await page.mouse.click(q.x,q.y);}
async function move(page,c,p){const q=await screen(c,p);await page.mouse.move(q.x,q.y);}
async function line(page,c,a,b){await click(page,c,a);await move(page,c,b);await page.waitForTimeout(130);await click(page,c,b);await ready(c);}
async function saved(page){
  await button(page,'Save').click();await expect(page.locator('.city-editor__status')).toContainText('City saved');
  return page.evaluate(()=>new Promise((resolve,reject)=>{
    const req=indexedDB.open('openvice-cities',1);
    req.onerror=()=>reject(req.error);req.onsuccess=()=>{const db=req.result,q=db.transaction('cities','readonly').objectStore('cities').getAll();
      q.onsuccess=()=>{db.close();resolve(JSON.parse(q.result.sort((a,b)=>b.summary.updatedAt-a.summary.updatedAt)[0].json));};q.onerror=()=>reject(q.error);};
  }));
}

test('F136 real 3D authoring: straight T/X, upgrade/reverse, curve/freehand/grid, undo and save/reopen',async({page})=>{
  test.setTimeout(240000);const errors=[],requests=[];page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.url().includes('cobra-head-street-light')&&r.ok())requests.push(r.url());});
  await page.addInitScript(()=>localStorage.setItem('openvice.progress','sentinel'));
  const c=await enter(page,fixture()),root=page.getByRole('region',{name:'OpenVice 3D city editor'});
  const check=page.getByRole('navigation',{name:'City tools'});for(const label of ['Straight','Curve','Freehand','Grid','Upgrade','Local street','Bridge'])await expect(button(page,label).locator('svg')).toHaveCount(1);
  await expect(check.getByLabel('Snap grid')).toBeChecked();await check.getByLabel('Snap length').check();await check.getByLabel('Snap length').uncheck();
  await line(page,c,P(-72,0),P(72,0));await expect(root).toHaveAttribute('data-roads','1');
  const first=(await saved(page)).roadEdges[0];await line(page,c,P(0,-72),P(0,72));await expect(root).toHaveAttribute('data-roads','4');await expect(root).toHaveAttribute('data-road-nodes','5');
  await expect.poll(()=>requests.length,{timeout:30000}).toBeGreaterThan(0);
  await button(page,'Upgrade').click();await button(page,'4-lane avenue').click();await click(page,c,P(-40,0));
  await expect(root).toHaveAttribute('data-road-selected',first.id);await button(page,'Apply upgrade').click();await ready(c);
  let doc=await saved(page),edge=doc.roadEdges.find(e=>e.id===first.id);expect(edge.profile).toBe('avenue');
  await button(page,'One-way 2 lanes').click();await click(page,c,P(-40,0));await button(page,'Apply upgrade').click();await ready(c);
  doc=await saved(page);edge=doc.roadEdges.find(e=>e.id===first.id);expect(edge.profile).toBe('one-way-two');
  await click(page,c,P(-40,0));await button(page,'Reverse direction').click();await ready(c);
  let reversed=(await saved(page)).roadEdges.find(e=>e.id===first.id);expect(reversed.from).toBe(edge.to);expect(reversed.to).toBe(edge.from);
  await button(page,'Curve').click();await button(page,'Local street').click();await click(page,c,P(-76,-48));await click(page,c,P(-44,-86));await move(page,c,P(-12,-48));await page.waitForTimeout(140);await click(page,c,P(-12,-48));await ready(c);
  await expect(root).toHaveAttribute('data-roads','5');doc=await saved(page);expect(doc.roadEdges.some(e=>e.points.length>4)).toBeTruthy();
  await button(page,'Freehand').click();await check.getByLabel('Snap angle').uncheck();await check.getByLabel('Snap grid').uncheck();await check.getByLabel('Snap existing roads').uncheck();
  const a=await screen(c,P(20,45)),b=await screen(c,P(44,55)),d=await screen(c,P(76,60));
  await page.mouse.move(a.x,a.y);await page.mouse.down();await page.mouse.move(b.x,b.y,{steps:10});await page.mouse.move(d.x,d.y,{steps:10});await page.mouse.up();await ready(c);
  await expect(root).toHaveAttribute('data-roads','6');
  const before=await saved(page);
  await button(page,'Grid').click();await page.getByLabel('Block spacing').fill('28');await page.getByLabel('Block spacing').press('Tab');
  await line(page,c,P(24,-76),P(80,-24));
  const grid=await saved(page);expect(grid.roadEdges.length).toBeGreaterThan(6);
  await button(page,'Undo').click();await ready(c);expect((await saved(page)).roadEdges).toEqual(before.roadEdges);
  await button(page,'Redo').click();await ready(c);const after=await saved(page);
  await button(page,'Main menu').click();await expect(c).toHaveCount(0);await button(page,'City editor (3D)').click();await button(page,'Road Bay · 512 m').click();await ready(c);
  expect((await saved(page)).roadEdges).toEqual(after.roadEdges);expect(await page.evaluate(()=>localStorage.getItem('openvice.progress'))).toBe('sentinel');expect(errors).toEqual([]);
});

test('F136 real bridge mode: ground road water rejection, deck build, direction graph, removal and undo',async({page})=>{
  test.setTimeout(180000);const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const c=await enter(page,fixture(true)),root=page.getByRole('region',{name:'OpenVice 3D city editor'});
  await click(page,c,P(-72,0));await move(page,c,P(72,0));await expect(root).toHaveAttribute('data-road-preview','invalid');
  await click(page,c,P(72,0));await expect(page.locator('.city-editor__status')).toContainText('dry ground');await expect(root).toHaveAttribute('data-roads','0');
  await button(page,'Bridge').click();await line(page,c,P(-72,0),P(72,0));await expect(root).toHaveAttribute('data-roads','1');
  const doc=await saved(page);expect(doc.roadEdges[0].grade).toBe(1);expect(doc.roadEdges[0].deckHeight).toBeGreaterThan(4);
  await button(page,'Remove road').click();await click(page,c,P(0,0));await button(page,'Confirm removal').click();await ready(c);await expect(root).toHaveAttribute('data-roads','0');
  await button(page,'Undo').click();await ready(c);expect((await saved(page)).roadEdges).toEqual(doc.roadEdges);
  await button(page,'Main menu').click();await expect(c).toHaveCount(0);expect(errors).toEqual([]);
});

test('Editor builds a road up uneven terrain and integrated Play drives uphill',async({page},testInfo)=>{
  test.setTimeout(240000);
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const doc=fixture();doc.name='Slope Bay';doc.settings.traffic=false;
  // Flat parking approach, then a 32% uphill section (formerly rejected at
  // 24%) with an irregular, modest cross-slope on the same terrain grid.
  for(const t of doc.tiles)for(let z=0;z<=16;z++)for(let x=0;x<=16;x++){
    const wx=(t.tx*16+x)*4-256,wz=(t.tz*16+z)*4-256;
    const rise=Math.max(0,Math.min(64,wx+24));
    t.heights[z*17+x]=2+.32*rise+Math.min(1,rise/12)*(.045*wz+.25*Math.sin(wx*.22)*Math.cos(wz*.16));
  }
  doc.spawn=P(-40,2.25);
  const c=await enter(page,doc),root=page.getByRole('region',{name:'OpenVice 3D city editor'});
  await click(page,c,P(-72,0));await move(page,c,P(72,0));
  await expect(root).toHaveAttribute('data-road-preview','valid',{timeout:30000});
  await click(page,c,P(72,0));await ready(c);await expect(root).toHaveAttribute('data-roads','1');
  const authored=await saved(page);expect(authored.roadEdges[0].grade).toBe(0);
  await button(page,'← Tools').click();await button(page,'Objects').click();
  await page.getByLabel('Asset role filter').selectOption('vehicle-spawn');
  await page.getByLabel('Search assets').fill('minivan');
  await page.locator('[data-asset="family-minivan-924de0"]').click();
  for(let i=0;i<6;i++)await page.keyboard.press('e');
  await expect.poll(async()=>{await move(page,c,P(-40,0));return root.getAttribute('data-ghost');},{timeout:20000}).toBe('valid');
  await click(page,c,P(-40,0));const car=await root.getAttribute('data-selected');expect(car).toBeTruthy();
  await expect(root).toHaveAttribute('data-selected-role','vehicle-spawn');
  const carPose=JSON.parse(await root.getAttribute('data-selected-pose'));expect(carPose.yaw).toBeCloseTo(Math.PI/2,6);
  await button(page,'Cancel / Esc').click();
  await expect(page.getByRole('img',{name:'Player start point'})).toBeVisible();
  const box=await c.boundingBox(),cx=box.x+box.width*.5,cy=box.y+box.height*.5;
  await page.mouse.move(cx,cy);await page.mouse.down({button:'right'});
  await page.mouse.move(cx+55,cy-74);await page.mouse.up({button:'right'});
  await page.mouse.move(cx,cy);await page.mouse.wheel(0,-400);await ready(c);await page.waitForTimeout(600);
  await page.screenshot({path:testInfo.outputPath('editor-slope-road.png')});
  await expect(button(page,'Play')).toBeEnabled();await button(page,'Play').click();
  await expect(page.getByRole('region',{name:'Custom map play'})).toBeVisible({timeout:60000});
  const state=async()=>JSON.parse(await page.locator('#city-play-diagnostics').textContent()||'{}');
  await expect.poll(async()=>(await state()).drivable??0,{timeout:30000}).toBeGreaterThan(0);
  await page.keyboard.press('e');await expect.poll(async()=>(await state()).driving,{timeout:15000}).toBe(car);
  await expect.poll(async()=>(await state()).drivingArt,{timeout:60000}).not.toBeNull();
  const start=(await state()).position;
  await page.keyboard.down('w');
  try{await expect.poll(async()=>(await state()).position.x,{timeout:30000,intervals:[300]}).toBeGreaterThan(-12);}
  finally{await page.keyboard.up('w');}
  const end=await state();
  expect(end.position.x-start.x).toBeGreaterThan(20);expect(end.position.y-start.y).toBeGreaterThan(2);
  expect(Math.abs(end.position.z)).toBeLessThan(3);
  expect(Math.abs(end.position.y-end.drivingArt.y)).toBeLessThan(2);
  await page.screenshot({path:testInfo.outputPath('editor-uphill-drive.png')});
  await button(page,'Back to editor').click();await ready(c);await expect(root).toHaveAttribute('data-roads','1');
  expect((await saved(page)).roadEdges).toEqual(authored.roadEdges);expect(errors).toEqual([]);
});
