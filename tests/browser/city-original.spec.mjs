import {test,expect} from '@playwright/test';
const B=(page,label)=>page.getByRole('button',{name:label,exact:true});
async function ready(c){await expect(c).toHaveAttribute('data-terrain-ready','true',{timeout:60000});await expect.poll(async()=>Number(await c.getAttribute('data-assets')),{timeout:90000}).toBeGreaterThan(45);}
async function saved(page){
  await B(page,'Save').click();await expect(page.locator('.city-editor__status')).toContainText('City saved');
  return page.evaluate(()=>new Promise((resolve,reject)=>{
    const req=indexedDB.open('openvice-cities',1);req.onerror=()=>reject(req.error);req.onsuccess=()=>{const db=req.result,q=db.transaction('cities','readonly').objectStore('cities').getAll();
      q.onsuccess=()=>{db.close();resolve(q.result.map(x=>JSON.parse(x.json)));};q.onerror=()=>reject(q.error);};
  }));
}
async function setTarget(page,c,target){
  const box=await c.boundingBox(),cam=JSON.parse(await c.getAttribute('data-camera'));
  const span=cam.distance*2*Math.tan(24*Math.PI/180)/box.height;
  const dx=(cam.x-target.x)/span,dz=(cam.z-target.z)/span;
  const n=Math.max(1,Math.ceil(Math.abs(dx)/(box.width*.35)),Math.ceil(Math.abs(dz)/(box.height*.35)));
  for(let i=0;i<n;i++){
    await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
    await page.mouse.down({button:'middle'});await page.mouse.move(box.x+box.width/2+dx/n,box.y+box.height/2+dz/n,{steps:2});await page.mouse.up({button:'middle'});
  }
}
async function zoom(page,c,distance){
  const box=await c.boundingBox(),cam=JSON.parse(await c.getAttribute('data-camera'));
  await page.mouse.move(box.x+box.width*.5,box.y+box.height*.5);await page.mouse.wheel(0,Math.log(distance/cam.distance)/.0015);
  await page.waitForTimeout(600);
}
async function screen(c,p){const b=await c.boundingBox(),cam=JSON.parse(await c.getAttribute('data-camera'));const span=cam.distance*2*Math.tan(24*Math.PI/180)/b.height;return {x:b.x+b.width/2+(p.x-cam.x)/span,y:b.y+b.height/2+(p.z-cam.z)/span};}
async function oblique(page,c){
  const b=await c.boundingBox();await page.mouse.move(b.x+b.width/2,b.y+b.height/2);await page.mouse.down({button:'right'});
  await page.mouse.move(b.x+b.width/2+50,b.y+b.height/2-88,{steps:5});await page.mouse.up({button:'right'});await page.waitForTimeout(500);
}
async function shot(page,name){if(process.env.F140_SHOTS){const c=page.getByLabel('City 3D viewport');if(await c.count()&&await c.isVisible())await expect.poll(async()=>Number(await c.getAttribute('data-assets')),{timeout:120000}).toBe(Number(await c.getAttribute('data-asset-budget')));await page.waitForTimeout(1200);await page.screenshot({path:process.env.F140_SHOTS+'/'+name+'.png'});}}
async function diagnostics(page){return JSON.parse(await page.locator('#city-play-diagnostics').textContent()||'{}');}
test('F140 original neighborhood and full-world copy through editor, save, local edit, Play/Return',async({page})=>{
  test.setTimeout(420000);
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{localStorage.setItem('openvice.progress','sentinel-original');localStorage.setItem('openvice.custom-map.v1','sentinel-v1');});
  await page.setViewportSize({width:1440,height:900});
  await page.goto('/?inspect=1&quality=balanced&backend=webgl2');
  await expect(page.locator('#scene-status')).toHaveAttribute('data-state','running',{timeout:90000});
  await page.keyboard.press('Escape');await B(page,'Exit').click();await B(page,'City editor (3D)').click();
  const c=page.getByLabel('City 3D viewport'),root=page.getByRole('region',{name:'OpenVice 3D city editor'});
  const startCopy=async(name,scope)=>{await page.getByLabel('New city name').fill(name);await page.getByLabel('Original copy area').selectOption(scope);await B(page,'Copy Original World').click();await expect(root).toHaveAttribute('data-original-source',scope,{timeout:90000});await ready(c);};
  await startCopy('Harbor proof','neighborhood');
  await B(page,'Top down').click();await zoom(page,c,175);await oblique(page,c);await shot(page,'harbor');
  const first=(await saved(page)).find(d=>d.name==='Harbor proof');expect(first.extent).toBe(512);expect(first.placements.length).toBeGreaterThan(500);
  // A real existing building is selected and deleted, not a fixture stamp.
  await B(page,'Top down').click();
  const cam=JSON.parse(await c.getAttribute('data-camera'));
  const candidate=first.placements.filter(p=>p.authored?.facade).sort((a,b)=>Math.hypot(a.point.x-cam.x,a.point.z-cam.z)-Math.hypot(b.point.x-cam.x,b.point.z-cam.z))[0];
  await setTarget(page,c,candidate.point);await zoom(page,c,90);await ready(c);
  const loc=await screen(c,candidate.point);await B(page,'Demolish').click();await page.mouse.click(loc.x,loc.y);
  await expect(root).not.toHaveAttribute('data-selected','');
  const selected=await root.getAttribute('data-selected');
  await B(page,'Remove selected').click();await expect(root).toHaveAttribute('data-placements',String(first.placements.length-1));
  const edited=(await saved(page)).find(d=>d.id===first.id);
  expect(edited.placements.find(p=>p.id===selected)).toBeUndefined();
  expect(edited.placements).toEqual(first.placements.filter(p=>p.id!==selected));
  await B(page,'Undo').click();await expect(root).toHaveAttribute('data-placements',String(first.placements.length));
  await B(page,'Redo').click();await expect(root).toHaveAttribute('data-placements',String(first.placements.length-1));
  await B(page,'Cities').click();await startCopy('Both islands proof','both-islands');
  const original=(await saved(page)).find(d=>d.name==='Both islands proof');
  expect(original.extent).toBe(2048);expect(original.placements.length).toBeGreaterThan(1200);expect(original.roadEdges.length).toBeGreaterThan(150);
  await B(page,'Overview').click();await ready(c);await shot(page,'overview');
  // Downtown actual buildings (same source coordinates translated, not scaled).
  await setTarget(page,c,{x:1184-original.originalSource.origin.x,z:-180-original.originalSource.origin.z});
  await zoom(page,c,230);await ready(c);await oblique(page,c);await shot(page,'downtown');
  // Play a real authored spawn. Keep both undo and redo stacks via a meta edit.
  await B(page,'Traffic: off').click();await B(page,'Undo').click();await expect(B(page,'Redo')).toBeEnabled();
  const revision=await root.getAttribute('data-revision');await expect(B(page,'Play')).toBeEnabled();
  await B(page,'Play').click();await expect(page.getByRole('region',{name:'Custom map play'})).toBeVisible({timeout:90000});
  await expect.poll(async()=>(await diagnostics(page)).tiles??0,{timeout:60000}).toBeGreaterThan(0);
  const before=(await diagnostics(page)).position;
  await page.keyboard.down('w');await page.waitForTimeout(1700);await page.keyboard.up('w');
  await expect.poll(async()=>{const p=(await diagnostics(page)).position;return Math.hypot(p.x-before.x,p.z-before.z);},{timeout:20000}).toBeGreaterThan(.5);
  await shot(page,'play');
  await B(page,'Back to editor').click();await ready(c);await expect(root).toHaveAttribute('data-revision',revision);await expect(B(page,'Redo')).toBeEnabled();
  await B(page,'Redo').click();await expect(B(page,'Traffic: on')).toBeVisible();
  await B(page,'Undo').click();
  const reSaved=(await saved(page)).find(d=>d.id===original.id);
  expect(reSaved.placements).toEqual(original.placements);expect(reSaved.roadEdges).toEqual(original.roadEdges);
  expect((await saved(page)).find(d=>d.id===first.id).placements).toEqual(edited.placements);
  // Drive an actual authored parked car, not a synthetic test vehicle.
  const car=original.placements.find(p=>p.authored.sourceId==='parked:4');
  const approach={x:car.point.x+Math.cos(car.yaw)*2.1,z:car.point.z-Math.sin(car.yaw)*2.1};
  await B(page,'Top down').click();await B(page,'Overview').click();await setTarget(page,c,approach);await zoom(page,c,65);await ready(c);
  await B(page,'Terrain').click();await B(page,'Start point').click();const spawnScreen=await screen(c,approach);await page.mouse.click(spawnScreen.x,spawnScreen.y);
  await expect(B(page,'Play')).toBeEnabled();await B(page,'Play').click();await expect(page.getByRole('region',{name:'Custom map play'})).toBeVisible({timeout:90000});
  await expect.poll(async()=>(await diagnostics(page)).drivable??0,{timeout:60000}).toBeGreaterThan(0);
  await page.keyboard.press('e');await expect.poll(async()=>(await diagnostics(page)).driving,{timeout:20000}).toBe(car.id);
  await expect.poll(async()=>(await diagnostics(page)).drivingArt,{timeout:60000}).not.toBeNull();
  const driveStart=(await diagnostics(page)).position, artStart=(await diagnostics(page)).drivingArt;
  await page.keyboard.down('w');await page.waitForTimeout(2600);await page.keyboard.up('w');
  await expect.poll(async()=>{const p=(await diagnostics(page)).position;return Math.hypot(p.x-driveStart.x,p.z-driveStart.z);},{timeout:20000}).toBeGreaterThan(1.5);
  await expect.poll(async()=>{const p=(await diagnostics(page)).drivingArt;return p?Math.hypot(p.x-artStart.x,p.z-artStart.z):0;},{timeout:20000}).toBeGreaterThan(1.5);
  const driven=await diagnostics(page);expect(Math.hypot(driven.position.x-driven.drivingArt.x,driven.position.z-driven.drivingArt.z)).toBeLessThan(1);
  await shot(page,'drive');
  for(let i=0;i<60;i++){
    const m=(await diagnostics(page)).drivingMotion;if(m.speed<.65)break;const key=m.forward>=0?'s':'w';
    await page.keyboard.down(key);await page.waitForTimeout(Math.min(140,Math.max(35,Math.abs(m.forward)*70)));await page.keyboard.up(key);
    await page.waitForTimeout(100);
  }
  expect((await diagnostics(page)).drivingMotion.speed).toBeLessThan(.85);
  await page.keyboard.press('e');await expect.poll(async()=>(await diagnostics(page)).driving,{timeout:15000}).toBeNull();
  await B(page,'Back to editor').click();await ready(c);await B(page,'Undo').click();
  await B(page,'Cities').click();await B(page,'Both islands proof · 2048 m').click();await ready(c);await expect(root).toHaveAttribute('data-placements',String(original.placements.length));
  expect(await page.evaluate(()=>localStorage.getItem('openvice.progress'))).toBe('sentinel-original');
  expect(await page.evaluate(()=>localStorage.getItem('openvice.custom-map.v1'))).toBe('sentinel-v1');
  await B(page,'Main menu').click();await expect(c).toHaveCount(0);await B(page,'Play').click();await B(page,/Original island/).click();
  await expect(page.locator('#scene-status')).toHaveAttribute('data-state','running',{timeout:90000});
  expect(await page.evaluate(()=>localStorage.getItem('openvice.progress'))).toBe('sentinel-original');
  expect(errors).toEqual([]);
});
