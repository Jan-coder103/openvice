import { test, expect } from '@playwright/test';
import { createCity, cityJSON, cityTilesPerSide, createCityHistory } from '../../src/editor/city.ts';
import { readFile } from 'node:fs/promises';
import { createAssetRegistry } from '../../src/assets/index.ts';
import { createEditorCatalog } from '../../src/assets/catalog.ts';
import { planRoads, planRoundabout } from '../../src/editor/city-road-network.ts';
import { curvedPath } from '../../src/editor/city-road-profiles.ts';
import { planZoning } from '../../src/editor/city-zoning.ts';
const catalog=createEditorCatalog(createAssetRegistry(JSON.parse(await readFile(new URL('../../public/models/manifest.json',import.meta.url),'utf8'))));
const button=(page,name)=>page.getByRole('button',{name,exact:true});
const P=(x,z)=>({x,z});
function fixture(wet=false){
  const doc=createCity(512,wet?'Bridge Bay':'F142 Road Bay',136,wet?'city-bridge-browser':'city-roads-browser');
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
async function enter(page,doc,{width=1440,height=900,quality='balanced'}={}){
  await page.setViewportSize({width,height});
  await page.goto('/?inspect=1&quality='+quality+'&backend=webgl2');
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

function seed(doc,paths,profile='local'){
  const plan=planRoads(doc,paths,profile,p=>catalog.get(p.assetId)?.footprint??null);
  if(plan.error)throw Error(plan.error);doc.nextId=plan.nextId;createCityHistory().commit(doc,plan.ops);
}
async function dragHandle(page,c,handle,target){
  const box=await handle.boundingBox();if(!box)throw Error('Missing visible handle');
  const end=await screen(c,target);
  await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
  await page.mouse.down();await page.mouse.move(end.x,end.y,{steps:5});await page.mouse.up();
}
test('F142 visible handles, cancel/confirm, connected circle, save and Play/Return',async({page},testInfo)=>{
  test.setTimeout(300000);const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const doc=fixture();
  seed(doc,[curvedPath(P(-100,-48),P(-56,-88),P(-12,-48))]);
  seed(doc,[[P(-100,40),P(-12,40)],[P(-56,0),P(-56,96)]]);
  doc.spawn=P(60,12);
  doc.settings.traffic=false;
  const c=await enter(page,doc),root=page.getByRole('region',{name:'OpenVice 3D city editor'});
  const before=await saved(page);await button(page,'Reshape').click();
  await page.getByLabel('Snap angle').uncheck();await page.getByLabel('Snap existing roads').uncheck();
  await click(page,c,P(-56,-68));
  await expect(page.locator('.city-editor__road-handle')).not.toHaveCount(0);
  const mid=doc.roadEdges[0].points[Math.floor(doc.roadEdges[0].points.length/2)];
  const handle=page.locator('[data-road-handle="'+doc.roadEdges[0].id+'@'+Math.floor(doc.roadEdges[0].points.length/2)+'"]');
  await expect(handle).toBeVisible();
  await dragHandle(page,c,handle,P(mid.x,mid.z-8));await expect(root).toHaveAttribute('data-road-pending','true');
  await page.screenshot({path:testInfo.outputPath('reshape-preview.png')});
  await button(page,'Cancel road edit').click();expect((await saved(page)).roadEdges).toEqual(before.roadEdges);
  await dragHandle(page,c,handle,P(mid.x,mid.z-8));await button(page,'Confirm road edit').click();await ready(c);
  const curved=await saved(page);expect(curved.roadEdges[0].points).not.toEqual(before.roadEdges[0].points);
  await click(page,c,P(-78,40));const junction=doc.roadNodes.find(n=>n.point.x===-56&&n.point.z===40);
  await dragHandle(page,c,page.locator('[data-road-handle="'+junction.id+'"]'),P(-48,48));await expect(root).toHaveAttribute('data-road-pending','true');
  await button(page,'Confirm road edit').click();await ready(c);
  const shifted=await saved(page);expect(shifted.roadNodes.find(n=>n.id===junction.id).point).toEqual(P(-48,48));
  expect(shifted.roadEdges.filter(e=>e.from===junction.id||e.to===junction.id)).toHaveLength(4);
  await button(page,'Roundabout').click();await page.getByLabel('Roundabout radius').fill('20');await page.getByLabel('Roundabout radius').press('Tab');
  await move(page,c,P(64,40));await expect(root).toHaveAttribute('data-road-preview','valid');
  await click(page,c,P(64,40));await expect(root).toHaveAttribute('data-road-pending','true');await button(page,'Confirm road edit').click();await ready(c);
  await button(page,'Straight').click();await page.getByLabel('Snap existing roads').check();
  for(const [a,b] of [[P(104,40),P(84,40)],[P(64,-12),P(64,20)],[P(12,40),P(44,40)],[P(64,96),P(64,60)]]){
    const count=Number(await root.getAttribute('data-roads'));await line(page,c,a,b);
    expect(Number(await root.getAttribute('data-roads')),await page.locator('.city-editor__status').textContent()).toBe(count+1);
  }
  const ring=await saved(page);expect(ring.roadEdges.filter(e=>e.profile==='roundabout')).toHaveLength(4);expect(ring.roadEdges.length).toBe(shifted.roadEdges.length+8);
  await button(page,'Traffic: off').click();await expect.poll(async()=>Number(await c.getAttribute('data-traffic-cars')),{timeout:30000}).toBeGreaterThan(0);
  await page.screenshot({path:testInfo.outputPath('roundabout-editor.png')});
  await button(page,'Play').click();await expect(page.getByRole('region',{name:'Custom map play'})).toBeVisible({timeout:60000});
  const diagnostics=async()=>JSON.parse((await page.locator('#city-play-diagnostics').textContent())||'{}');
  await expect.poll(async()=>(await diagnostics()).traffic?.length??0,{timeout:30000}).toBeGreaterThan(0);
  const start=(await diagnostics()).position;await page.keyboard.down('s');await page.waitForTimeout(1200);await page.keyboard.up('s');
  expect(Math.hypot((await diagnostics()).position.x-start.x,(await diagnostics()).position.z-start.z)).toBeGreaterThan(.5);
  await page.screenshot({path:testInfo.outputPath('roundabout-play.png')});
  await button(page,'Back to editor').click();await ready(c);expect((await saved(page)).roadEdges).toEqual(ring.roadEdges);
  await button(page,'Main menu').click();await button(page,'City editor (3D)').click();await button(page,'F142 Road Bay · 512 m').click();await ready(c);
  expect((await saved(page)).roadEdges).toEqual(ring.roadEdges);expect(errors).toEqual([]);
});
test('F142 widening previews affected lots then explicit apply preserves ownership',async({page},testInfo)=>{
  test.setTimeout(180000);const doc=fixture();
  seed(doc,[[P(-100,0),P(100,0)]]);
  const z=planZoning(doc,catalog,{kind:'residential',density:1,mode:'zone-fill',points:[P(0,14)],radius:12});
  if(z.error)throw Error(z.error);doc.nextId=z.nextId;createCityHistory().commit(doc,z.ops);
  doc.settings.traffic=false;
  const c=await enter(page,doc),before=await saved(page);
  await button(page,'Upgrade').click();await button(page,'4-lane avenue').click();await click(page,c,P(0,0));
  await expect(page.locator('.city-editor__road-review')).toContainText('relocated parcel(s)');
  await page.screenshot({path:testInfo.outputPath('frontage-preview.png')});
  await button(page,'Cancel road edit').click();expect((await saved(page)).parcels).toEqual(before.parcels);
  await click(page,c,P(0,0));await button(page,'Apply upgrade').click();await ready(c);
  const after=await saved(page);expect(after.roadEdges[0].profile).toBe('avenue');expect(after.parcels.map(p=>p.id)).toEqual(before.parcels.map(p=>p.id));
  expect(after.parcels).not.toEqual(before.parcels);await button(page,'Undo').click();await ready(c);expect((await saved(page)).parcels).toEqual(before.parcels);
  await button(page,'Redo').click();await ready(c);expect((await saved(page)).parcels).toEqual(after.parcels);
});

test('F142 drive a complete real loop and exit through an approach',async({page},testInfo)=>{
  test.setTimeout(300000);
  const doc=fixture(),h=createCityHistory(),plan=planRoundabout(doc,P(0,0),24);
  if(plan.error)throw Error(plan.error);doc.nextId=plan.nextId;h.commit(doc,plan.ops);
  seed(doc,[[P(84,0),P(24,0)]]);seed(doc,[[P(0,-84),P(0,-24)]]);
  doc.spawn=P(26.3,0);doc.settings.traffic=false;
  doc.placements.push({id:'loop-car',assetId:'legacy:minivan',point:P(24,0),yaw:Math.PI,scale:1,origin:'manual',parcelId:null,role:'vehicle-spawn'});
  const c=await enter(page,doc,{width:800,height:540,quality:'low'});
  await button(page,'Play').click();await expect(page.getByRole('region',{name:'Custom map play'})).toBeVisible({timeout:60000});
  const read=async()=>JSON.parse((await page.locator('#city-play-diagnostics').textContent())||'{}');
  await expect.poll(async()=>(await read()).drivable??0,{timeout:30000}).toBeGreaterThan(0);
  await page.keyboard.press('e');await expect.poll(async()=>(await read()).driving,{timeout:15000}).toBe('loop-car');
  await expect.poll(async()=>(await read()).drivingArt,{timeout:30000}).not.toBeNull();
  const keys=new Set();
  async function controls(next){
    for(const k of [...keys])if(!next.includes(k)){await page.keyboard.up(k);keys.delete(k);}
    for(const k of next)if(!keys.has(k)){await page.keyboard.down(k);keys.add(k);}
  }
  const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
  async function driveToward(s,target,speed){
    const err=wrap(Math.atan2(target.x-s.position.x,target.z-s.position.z)-s.drivingMotion.yaw),next=[];
    if(s.drivingMotion.speed<speed)next.push('w');
    if(err>.055)next.push('a');else if(err<-.055)next.push('d');
    await controls(next);
    // Software-rendered frames can be much slower than wall time. Drive
    // using the real fixed-step counter so controller sampling is bounded
    // in simulation seconds, not the host's variable rendering cadence.
    await page.waitForFunction(steps=>{
      const text=document.querySelector('#city-play-diagnostics')?.textContent;
      return !!text&&JSON.parse(text).physics.steps>=steps+8;
    },s.physics.steps,{timeout:15000});
  }
  let state=await read(),lastAngle=Math.atan2(state.position.z,state.position.x),progress=0,maxDeviation=0;
  try{
    for(let i=0;i<420&&progress<Math.PI*2+.02;i++){
      const angle=Math.atan2(state.position.z,state.position.x),radius=Math.hypot(state.position.x,state.position.z);
      progress+=wrap(lastAngle-angle);lastAngle=angle;maxDeviation=Math.max(maxDeviation,Math.abs(radius-24));
      await driveToward(state,P(24*Math.cos(angle-.19),24*Math.sin(angle-.19)),5.4);state=await read();
      if(i===90)await page.screenshot({path:testInfo.outputPath('roundabout-real-drive.png')});
      if(maxDeviation>7)break;
    }
    console.log('F142 driven ring',progress,maxDeviation,state.position,state.drivingMotion);
    expect(progress).toBeGreaterThan(Math.PI*2-.08);expect(maxDeviation).toBeLessThan(3.5);
    // Continue to the north exit on a second quarter, then leave the circle.
    for(let i=0;i<160&&progress<Math.PI*2+Math.PI/2-.20;i++){
      const angle=Math.atan2(state.position.z,state.position.x);progress+=wrap(lastAngle-angle);lastAngle=angle;
      await driveToward(state,P(24*Math.cos(angle-.19),24*Math.sin(angle-.19)),4.6);state=await read();
    }
    for(let i=0;i<160&&state.position.z>-44;i++){
      await driveToward(state,P(1.5,-50),4.6);state=await read();
    }
    console.log('F142 exit',state.position,state.drivingMotion);
    expect(state.position.z).toBeLessThan(-40);expect(Math.abs(state.position.x-1.5)).toBeLessThan(1.5);
    expect(Math.hypot(state.position.x-state.drivingArt.x,state.position.z-state.drivingArt.z)).toBeLessThan(1.2);
    await page.screenshot({path:testInfo.outputPath('roundabout-real-exit.png')});
  }finally{await controls([]);}
  await button(page,'Back to editor').click();await ready(c);expect((await saved(page)).roadEdges).toEqual(doc.roadEdges);
});
