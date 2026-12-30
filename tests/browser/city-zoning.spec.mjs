import { test, expect } from '@playwright/test';
import { createCity, cityJSON, cityTilesPerSide, createCityHistory } from '../../src/editor/city.ts';
import { planRoads } from '../../src/editor/city-road-network.ts';
const B=(page,name)=>page.getByRole('button',{name,exact:true});
const P=(x,z)=>({x,z});
function fixture(){
  const doc=createCity(512,'Pelican Heights',138,'city-zoning-browser');
  for(let tz=0;tz<cityTilesPerSide(doc);tz++)for(let tx=0;tx<cityTilesPerSide(doc);tx++){
    const surfaces=[];
    for(let z=0;z<16;z++)for(let x=0;x<16;x++){
      const wx=(tx*16+x+.5)*4-256,wz=(tz*16+z+.5)*4-256;
      const v=Math.abs(wx)<144&&Math.abs(wz)<120?2:0;
      if(surfaces.at(-2)===v)surfaces[surfaces.length-1]++;else surfaces.push(v,1);
    }
    if(surfaces.some((n,i)=>i%2===0&&n!==0))doc.tiles.push({tx,tz,surfaces,heights:Array(289).fill(.25)});
  }
  const plan=planRoads(doc,[[P(-100,-48),P(100,-48)],[P(-100,48),P(100,48)],[P(-100,-48),P(-100,48)],[P(100,-48),P(100,48)]],'local');
  if(plan.error)throw Error(plan.error);doc.nextId=plan.nextId;createCityHistory().commit(doc,plan.ops);return doc;
}
async function ready(c){await expect(c).toHaveAttribute('data-terrain-ready','true',{timeout:30000});}
async function screen(c,p){
  const b=await c.boundingBox(),cam=JSON.parse(await c.getAttribute('data-camera'));
  const span=cam.distance*2*Math.tan(24*Math.PI/180)/b.height;
  return {x:b.x+b.width/2+(p.x-cam.x)/span,y:b.y+b.height/2+(p.z-cam.z)/span};
}
async function click(page,c,p,button='left'){const q=await screen(c,p);await page.mouse.click(q.x,q.y,{button});}
async function drag(page,c,a,b){const x=await screen(c,a),y=await screen(c,b);await page.mouse.move(x.x,x.y);await page.mouse.down();await page.mouse.move(y.x,y.y,{steps:10});await page.mouse.up();}
async function saved(page){
  await B(page,'Save').click();await expect(page.locator('.city-editor__status')).toContainText('City saved');
  return page.evaluate(()=>new Promise((resolve,reject)=>{
    const req=indexedDB.open('openvice-cities',1);
    req.onerror=()=>reject(req.error);req.onsuccess=()=>{const db=req.result,q=db.transaction('cities','readonly').objectStore('cities').getAll();
      q.onsuccess=()=>{db.close();resolve(JSON.parse(q.result.sort((a,b)=>b.summary.updatedAt-a.summary.updatedAt)[0].json));};q.onerror=()=>reject(q.error);};
  }));
}
test('F138 real city editor zones, model growth, overlay, fill/marquee/brush, pin, confirm erase, undo and reopen',async({page})=>{
  test.setTimeout(240000);const errors=[],models=[];page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.url().includes('.glb')&&r.ok())models.push(r.url());});
  await page.setViewportSize({width:1440,height:960});
  await page.goto('/?inspect=1&quality=balanced&backend=webgl2');
  await expect(page.locator('#scene-status')).toHaveAttribute('data-state','running',{timeout:60000});
  await page.keyboard.press('Escape');await B(page,'Exit').click();await B(page,'City editor (3D)').click();
  await page.getByLabel('City JSON file').setInputFiles({name:'zoning.city.json',mimeType:'application/json',buffer:Buffer.from(cityJSON(fixture()))});
  const c=page.getByLabel('City 3D viewport'),root=page.getByRole('region',{name:'OpenVice 3D city editor'});
  await ready(c);await B(page,'Top down').click();await B(page,'Zones').click();
  for(const name of ['Residential','Commercial','Industrial','Office','Zone brush','Marquee','Fill frontage','Erase zone','Inspect parcel'])await expect(B(page,name).locator('svg')).toHaveCount(1);
  await expect(c).toHaveAttribute('data-zone-overlay','true');
  await B(page,'Fill frontage').click();await click(page,c,P(0,-32));await ready(c);
  let doc=await saved(page);expect(doc.parcels.length).toBeGreaterThan(5);expect(doc.parcels.filter(p=>p.placementId).length).toBeGreaterThan(5);
  await B(page,'Commercial').click();await B(page,'Marquee').click();await drag(page,c,P(-75,-78),P(75,-62));await ready(c);
  doc=await saved(page);expect(doc.zones.some(z=>z.kind==='commercial')).toBeTruthy();
  await B(page,'Industrial').click();await B(page,'Zone brush').click();await drag(page,c,P(-65,67),P(65,67));await ready(c);
  doc=await saved(page);expect(doc.zones.some(z=>z.kind==='industrial')).toBeTruthy();
  await B(page,'Office').click();await page.getByLabel('Zone density').selectOption('3');await B(page,'Fill frontage').click();await click(page,c,P(0,20));await ready(c);
  doc=await saved(page);expect(new Set(doc.zones.map(z=>z.kind)).size).toBe(4);
  expect(doc.placements.some(p=>p.parcelId&&(p.assetId.includes('skyline')||p.assetId.startsWith('zoning-office-high')))).toBeTruthy();
  await expect.poll(async()=>Number(await c.getAttribute('data-assets')),{timeout:60000}).toBe(doc.placements.length);
  await expect(c).toHaveAttribute('data-growing','0',{timeout:20000});
  await page.waitForTimeout(1400);
  // Actual game browser shots, exclusively when explicitly requested by the local runner.
  if(process.env.F138_SHOTS){
    await c.screenshot({path:process.env.F138_SHOTS+'/zones-canvas.png'});
    await page.screenshot({path:process.env.F138_SHOTS+'/zones.png'});
    const b=await c.boundingBox();await page.mouse.move(b.x+b.width/2,b.y+b.height/2);await page.mouse.down({button:'right'});await page.mouse.move(b.x+b.width/2+42,b.y+b.height/2-76,{steps:10});await page.mouse.up({button:'right'});
    await B(page,'← Tools').click();await expect(c).toHaveAttribute('data-zone-overlay','false');await page.waitForTimeout(900);await page.screenshot({path:process.env.F138_SHOTS+'/city.png'});
    // Closer actual oblique view, not a generated illustration.
    const area=await c.boundingBox();await page.mouse.move(area.x+area.width/2,area.y+area.height/2);await page.mouse.wheel(0,-360);await page.waitForTimeout(900);await page.screenshot({path:process.env.F138_SHOTS+'/detail.png'});await page.mouse.wheel(0,360);await page.waitForTimeout(400);await B(page,'Top down').click();await B(page,'Zones').click();
  }
  const p=doc.parcels.find(p=>p.placementId&&doc.zones.find(z=>z.id===p.zoneId)?.kind==='residential');
  const center=p.points.reduce((sum,q)=>P(sum.x+q.x/4,sum.z+q.z/4),P(0,0));
  await B(page,'Inspect parcel').click();await click(page,c,center);await B(page,'Pin').click();await ready(c);
  doc=await saved(page);expect(doc.parcels.find(q=>q.id===p.id).pinned).toBe(true);
  await B(page,'Erase zone').click();await click(page,c,center,'right');await expect(page.locator('.city-editor__status')).toContainText('protected');expect((await saved(page)).parcels.some(q=>q.id===p.id)).toBe(true);
  await B(page,'Inspect parcel').click();await click(page,c,center);await B(page,'Unpin').click();await ready(c);
  await B(page,'Erase zone').click();await click(page,c,center,'right');await expect(root).toHaveAttribute('data-zone-pending','true');
  await B(page,'Keep buildings').click();expect((await saved(page)).parcels.some(q=>q.id===p.id)).toBe(true);
  await click(page,c,center,'right');await B(page,'Confirm zoning edit').click();await ready(c);expect((await saved(page)).parcels.some(q=>q.id===p.id)).toBe(false);
  await B(page,'Undo').click();await ready(c);expect((await saved(page)).parcels.find(q=>q.id===p.id).placementId).toBe(p.placementId);
  await B(page,'Redo').click();await ready(c);expect((await saved(page)).parcels.some(q=>q.id===p.id)).toBe(false);
  await B(page,'Undo').click();await ready(c);
  await B(page,'Inspect parcel').click();await click(page,c,center);await B(page,'Convert to manual').click();await ready(c);
  doc=await saved(page);expect(doc.parcels.some(q=>q.id===p.id)).toBe(false);expect(doc.placements.find(q=>q.id===p.placementId).origin).toBe('manual');
  await page.getByLabel('Keep zone overlay visible').check();await B(page,'← Tools').click();await expect(c).toHaveAttribute('data-zone-overlay','true');
  await B(page,'Preview').click();await expect(c).toHaveAttribute('data-zone-overlay','false');await B(page,'Return to editor').click();
  await B(page,'Main menu').click();await expect(c).toHaveCount(0);await B(page,'City editor (3D)').click();await B(page,'Pelican Heights · 512 m').click();await ready(c);
  const reopened=await saved(page);expect(reopened.parcels).toEqual(doc.parcels);expect(reopened.placements).toEqual(doc.placements);
  expect(models.some(u=>u.includes('zoning-office-high')||u.includes('skyline')||u.includes('house'))).toBeTruthy();expect(errors).toEqual([]);
});
