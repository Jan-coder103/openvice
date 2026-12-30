import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { createAssetRegistry } from '../../src/assets/index.ts';
import { createEditorCatalog } from '../../src/assets/catalog.ts';
import { createCity, cityJSON, cityTilesPerSide, createCityHistory } from '../../src/editor/city.ts';
import { planRoads } from '../../src/editor/city-road-network.ts';
import { planZoning } from '../../src/editor/city-zoning.ts';
import { createCityLotDressing } from '../../src/editor/city-lot-dressing.ts';
import { validateCitySpawn } from '../../src/editor/city-traffic.ts';
const catalog=createEditorCatalog(createAssetRegistry(JSON.parse(await readFile(new URL('../../public/models/manifest.json',import.meta.url),'utf8'))));
const B=(page,name)=>page.getByRole('button',{name,exact:true});
const P=(x,z)=>({x,z}),center=ps=>ps.reduce((s,p)=>P(s.x+p.x/ps.length,s.z+p.z/ps.length),P(0,0));
function fixture(){
  const doc=createCity(512,'Density Districts',143,'density-browser'),h=createCityHistory();
  for(let tz=0;tz<cityTilesPerSide(doc);tz++)for(let tx=0;tx<cityTilesPerSide(doc);tx++){
    const surfaces=[];
    for(let z=0;z<16;z++)for(let x=0;x<16;x++){
      const wx=(tx*16+x+.5)*4-256,wz=(tz*16+z+.5)*4-256,v=Math.abs(wx)<160&&Math.abs(wz)<144?2:0;
      if(surfaces.at(-2)===v)surfaces[surfaces.length-1]++;else surfaces.push(v,1);
    }
    if(surfaces.some((n,i)=>i%2===0&&n!==0))doc.tiles.push({tx,tz,surfaces,heights:Array(289).fill(.25)});
  }
  function apply(plan){if(plan.error)throw Error(plan.error);doc.nextId=plan.nextId;if(plan.ops.length)h.commit(doc,plan.ops);}
  apply(planRoads(doc,[...[-100,-20,60].map(z=>[P(-136,z),P(136,z)]),[P(-136,-100),P(-136,60)],[P(136,-100),P(136,60)]],'local'));
  for(const [i,z] of [-100,-20,60].entries())for(const [j,kind] of ['residential','commercial','industrial','office'].entries()){
    const plan=planZoning(doc,catalog,{kind,density:i+1,mode:'zone-brush',points:[P([-100,-34,34,100][j],z+15)],radius:i===2?3:8});
    if(plan.error||!plan.built||plan.fallback)throw Error('Missing comparison '+kind+' '+(i+1)+' '+plan.error);apply(plan);
  }
  doc.settings.traffic=false;
  const dressing=createCityLotDressing(doc,catalog),pad=dressing.patches.find(p=>p.kind==='parking'&&doc.zones.find(z=>z.id===doc.parcels.find(q=>q.id===p.owner).zoneId)?.kind==='residential'&&doc.zones.find(z=>z.id===doc.parcels.find(q=>q.id===p.owner).zoneId)?.density===1);
  if(!pad)throw Error('Missing low residential driveway');
  const car={id:'density-drive-car',assetId:'legacy:minivan',point:center(pad.points),yaw:Math.PI,scale:1,origin:'manual',parcelId:null,role:'vehicle-spawn'};
  doc.placements.push(car);
  for(const dx of [2.25,-2.25,2.4,-2.4]){doc.spawn=P(car.point.x+dx,car.point.z);if(validateCitySpawn(doc,catalog).ok)break;}
  if(!validateCitySpawn(doc,catalog).ok)throw Error('No safe driveway spawn');
  return doc;
}
async function ready(c){await expect(c).toHaveAttribute('data-terrain-ready','true',{timeout:60000});}
async function saved(page){
  await B(page,'Save').click();await expect(page.locator('.city-editor__status')).toContainText('City saved');
  return page.evaluate(()=>new Promise((resolve,reject)=>{const r=indexedDB.open('openvice-cities',1);r.onerror=()=>reject(r.error);r.onsuccess=()=>{const db=r.result,q=db.transaction('cities','readonly').objectStore('cities').getAll();q.onsuccess=()=>{db.close();resolve(JSON.parse(q.result.sort((a,b)=>b.summary.updatedAt-a.summary.updatedAt)[0].json));};q.onerror=()=>reject(q.error);};}));
}
async function screen(c,p){const b=await c.boundingBox(),cam=JSON.parse(await c.getAttribute('data-camera')),span=cam.distance*2*Math.tan(24*Math.PI/180)/b.height;return{x:b.x+b.width/2+(p.x-cam.x)/span,y:b.y+b.height/2+(p.z-cam.z)/span};}
async function click(page,c,p){const q=await screen(c,p);await page.mouse.click(q.x,q.y);}
async function orbit(page,c,dx,dy){const b=await c.boundingBox(),p={x:b.x+b.width/2,y:b.y+b.height/2};await page.mouse.move(p.x,p.y);await page.mouse.down({button:'right'});await page.mouse.move(p.x+dx,p.y+dy,{steps:10});await page.mouse.up({button:'right'});}
async function panTo(page,c,p){const b=await c.boundingBox(),q=await screen(c,p);await page.mouse.move(q.x,q.y);await page.mouse.down({button:'middle'});await page.mouse.move(b.x+b.width/2,b.y+b.height/2,{steps:10});await page.mouse.up({button:'middle'});}
test('F143 comparison district, real GLB densities, dressing, confirmed regrow and driveway Play/Return',async({page},testInfo)=>{
  test.setTimeout(300000);const errors=[],requests=[];page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.url().includes('.glb')&&r.ok())requests.push(r.url());});
  const doc=fixture(),expected=createCityLotDressing(doc,catalog);
  await page.setViewportSize({width:1440,height:900});await page.goto('/?inspect=1&quality=balanced&backend=webgl2');
  await expect(page.locator('#scene-status')).toHaveAttribute('data-state','running',{timeout:60000});await page.keyboard.press('Escape');await B(page,'Exit').click();await B(page,'City editor (3D)').click();
  await page.getByLabel('City JSON file').setInputFiles({name:'density.city.json',mimeType:'application/json',buffer:Buffer.from(cityJSON(doc))});
  const c=page.getByLabel('City 3D viewport'),root=page.getByRole('region',{name:'OpenVice 3D city editor'});await ready(c);
  await expect(c).toHaveAttribute('data-lot-dressed',String(expected.dressedLots));await expect(c).toHaveAttribute('data-lot-parking',String(expected.parkedBays));await expect(c).toHaveAttribute('data-lot-plants',String(expected.plants.length));
  // Actual imported scene, not a render mock-up. Zoom slightly out for the 3 rows.
  await B(page,'Top down').click();
  const bounds=await c.boundingBox();await page.mouse.move(bounds.x+bounds.width/2,bounds.y+bounds.height/2);await page.mouse.wheel(0,120);await ready(c);await orbit(page,c,410,-120);await ready(c);
  const expectedModels=[...new Set(doc.placements.filter(p=>p.assetId.startsWith('zoning-')).map(p=>p.assetId))];
  await expect.poll(()=>expectedModels.filter(id=>requests.some(u=>u.includes('/'+id+'.glb'))).length,{timeout:60000}).toBe(expectedModels.length);
  await page.waitForTimeout(1200);await page.screenshot({path:testInfo.outputPath('density-comparison.png')});
  await B(page,'Top down').click();await panTo(page,c,P(0,75));await page.mouse.move(bounds.x+bounds.width/2,bounds.y+bounds.height/2);await page.mouse.wheel(0,-370);await ready(c);await orbit(page,c,412,-132);await ready(c);await page.waitForTimeout(1400);await page.screenshot({path:testInfo.outputPath('high-density-detail.png')});
  // Paint an additional high-density residential parcel through the real UI.
  await B(page,'Top down').click();await B(page,'Overview').click();await ready(c);await B(page,'Zones').click();await B(page,'Residential').click();await page.getByLabel('Zone density').selectOption('3');await B(page,'Zone brush').click();await click(page,c,P(-90,-37));await ready(c);
  const after=await saved(page);const priorIds=new Set(doc.parcels.map(q=>q.id)),newLots=after.parcels.filter(q=>!priorIds.has(q.id));expect(newLots.length).toBeGreaterThan(0);
  expect(newLots.some(q=>after.placements.find(p=>p.id===q.placementId)?.assetId.startsWith('zoning-residential-high'))).toBeTruthy();
  const p=newLots.find(q=>q.placementId),point=center(p.points);
  await B(page,'Inspect parcel').click();await click(page,c,point);await expect(page.locator('.city-editor__status')).toContainText('built high');
  await B(page,'Regrow building').click();await expect(root).toHaveAttribute('data-zone-pending','true');await B(page,'Keep buildings').click();
  expect((await saved(page)).placements).toEqual(after.placements);
  await B(page,'Inspect parcel').click();await click(page,c,point);await B(page,'Pin').click();await ready(c);await expect(B(page,'Regrow building')).toBeDisabled();
  await B(page,'Unpin').click();await ready(c);await B(page,'Regrow building').click();await B(page,'Confirm zoning edit').click();await ready(c);
  await B(page,'Undo').click();await ready(c);
  const restored=await saved(page);expect(restored.parcels.find(q=>q.id===p.id).placementId).toBe(p.placementId);
  await B(page,'Play').click();await expect(page.getByRole('region',{name:'Custom map play'})).toBeVisible({timeout:60000});
  const read=async()=>JSON.parse((await page.locator('#city-play-diagnostics').textContent())||'{}');
  await expect.poll(async()=>(await read()).lotDressing?.residentLots??0,{timeout:30000}).toBeGreaterThan(0);
  expect((await read()).lotDressing.parking).toBeGreaterThan(0);
  await expect.poll(async()=>(await read()).drivable??0,{timeout:30000}).toBeGreaterThan(0);
  await page.keyboard.press('e');await expect.poll(async()=>(await read()).driving,{timeout:15000}).toBe('density-drive-car');
  await expect.poll(async()=>(await read()).drivingArt,{timeout:30000}).not.toBeNull();
  const initial=(await read()).position;
  await page.keyboard.down('w');
  try{await expect.poll(async()=>initial.z-(await read()).position.z,{timeout:45000}).toBeGreaterThan(8);}
  finally{await page.keyboard.up('w');}
  const final=await read();expect(final.position.z).toBeLessThan(initial.z-8);expect(Math.abs(final.position.y-initial.y)).toBeLessThan(1.0);expect(Math.hypot(final.position.x-final.drivingArt.x,final.position.z-final.drivingArt.z)).toBeLessThan(1.3);
  await page.screenshot({path:testInfo.outputPath('driveway-play.png')});
  await B(page,'Back to editor').click();await ready(c);
  expect((await saved(page)).parcels).toEqual(restored.parcels);
  await B(page,'Main menu').click();await B(page,'City editor (3D)').click();await B(page,'Density Districts · 512 m').click();await ready(c);
  expect((await saved(page)).placements).toEqual(restored.placements);expect(errors).toEqual([]);
});
