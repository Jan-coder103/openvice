import { test, expect } from '@playwright/test';
import { cityJSON } from '../../src/editor/city.ts';
import { poiCity, coastalPoiCity } from '../fixtures/f150-city.mjs';
const B=(page,name)=>page.getByRole('button',{name,exact:true});
async function diag(page){return JSON.parse(await page.locator('#city-play-diagnostics').textContent()||'{}');}
async function row(page){return page.evaluate(()=>new Promise((resolve,reject)=>{const r=indexedDB.open('openvice-cities');r.onerror=()=>reject(r.error);r.onsuccess=()=>{const db=r.result,q=db.transaction('progress').objectStore('progress').getAll();q.onsuccess=()=>{db.close();resolve(q.result[0]);};q.onerror=()=>reject(q.error);};}));}
async function seed(page,overrides={}){return page.evaluate(overrides=>new Promise((resolve,reject)=>{const r=indexedDB.open('openvice-cities');r.onerror=()=>reject(r.error);r.onsuccess=()=>{const db=r.result,tx=db.transaction(['cities','progress'],'readwrite'),get=tx.objectStore('cities').getAll();get.onsuccess=()=>{const city=get.result[0].summary,store=tx.objectStore('progress'),prior=store.get(city.id);prior.onsuccess=()=>store.put({cityId:city.id,generation:(prior.result?.generation??0)+1,updatedAt:Date.now(),checkpoint:{version:2,cityId:city.id,revision:city.revision,place:{x:-12,z:6,y:.25},balance:500,health:70,dayOffset:100,updatedAt:Date.now(),vehicle:null,...prior.result?.checkpoint,...overrides}});};tx.oncomplete=()=>{db.close();resolve();};tx.onabort=()=>reject(tx.error);};}),overrides);}
async function play(page){await B(page,'Play').click();await page.getByRole('button',{name:/Service Bay/}).click();await expect(page.getByRole('region',{name:'Custom map play'})).toBeVisible({timeout:60000});await expect.poll(async()=> (await diag(page)).pois?.sites?.length??0,{timeout:60000}).toBe(8);}
async function leave(page){await page.keyboard.press('Escape');await page.getByRole('dialog',{name:'Paused'}).getByRole('button',{name:'Exit to title',exact:true}).click();await expect(B(page,'Play')).toBeVisible({timeout:60000});}
async function teleport(page,point){await page.keyboard.press('m');await expect(page.locator('#island-map')).toBeVisible();const b=await page.locator('.game-map-dialog__image').boundingBox();await page.mouse.click(b.x+b.width*(point.x+256)/512,b.y+b.height*(point.z+256)/512);await expect(page.locator('#island-map')).toBeHidden();await expect.poll(async()=>{const s=await diag(page);return !s.paused&&Math.hypot(s.position.x-point.x,s.position.z-point.z)<3;},{timeout:30000}).toBe(true);}
async function walkInside(page){await page.keyboard.down('w');try{await expect.poll(async()=>{const s=await diag(page);return Math.hypot(s.player?.pose?.position?.x??100,s.player?.pose?.position?.z??100);},{timeout:30000}).toBeLessThan(1.3);}finally{await page.keyboard.up('w');}}

test('F150 real city POI roles, shared interior, purchase, delivery and menu checkpoint',async({page})=>{
  test.setTimeout(300000);const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{if(!localStorage.getItem('openvice.progress'))localStorage.setItem('openvice.progress','sentinel-original');});
  await page.setViewportSize({width:960,height:600});await page.goto('/?inspect=1&save=1&missions=1&quality=low&backend=webgl2');
  await expect(page.locator('#scene-status')).toHaveAttribute('data-state','running',{timeout:60000});await page.keyboard.press('Escape');await B(page,'Exit').click();await B(page,'City editor (3D)').click();
  await page.getByLabel('City JSON file').setInputFiles({name:'service.city.json',mimeType:'application/json',buffer:Buffer.from(cityJSON(poiCity()))});
  const canvas=page.getByLabel('City 3D viewport');await expect(canvas).toHaveAttribute('data-terrain-ready','true',{timeout:60000});
  await expect(page.locator('.city-editor__poi-marker')).toHaveCount(8);
  if(process.env.F150_SHOTS)await page.screenshot({path:process.env.F150_SHOTS+'/editor.png'});
  await B(page,'Save').click();await expect(page.locator('.city-editor__status')).toContainText('City saved');await B(page,'Main menu').click();await seed(page);await play(page);
  expect((await diag(page)).balance).toBe(500);expect((await diag(page)).health).toBe(70);
  // First explicit E accepts the generated route, second opens the same building.
  await page.keyboard.press('e');await expect.poll(async()=>(await diag(page)).pois.delivery.active,{timeout:10000}).not.toBeNull();
  await page.keyboard.press('e');await expect(page.getByLabel('POI interior')).toBeVisible({timeout:60000});await expect.poll(async()=>(await diag(page)).poiInterior,{timeout:60000}).toBe('a-shop');
  if(process.env.F150_SHOTS)await page.screenshot({path:process.env.F150_SHOTS+'/interior.png'});
  await walkInside(page);await page.keyboard.press('e');const service=page.getByRole('dialog',{name:'Point of interest services'});await expect(service).toBeVisible({timeout:20000});
  if(process.env.F150_SHOTS)await page.screenshot({path:process.env.F150_SHOTS+'/store.png'});
  await service.getByRole('button',{name:'Buy Citrus cup · $6',exact:true}).click();await expect(service).toContainText('Cash $494');await service.getByRole('button',{name:'Close (Esc)',exact:true}).click();
  await page.locator('.city-poi-interior__exit').click();await expect(page.getByLabel('POI interior')).toHaveCount(0,{timeout:30000});
  await expect.poll(async()=>(await diag(page)).balance,{timeout:10000}).toBe(494);
  const delivery=(await diag(page)).pois.delivery.objective;
  await teleport(page,delivery.stop);await page.keyboard.press('e');await expect.poll(async()=>(await diag(page)).pois.delivery.completed.length,{timeout:10000}).toBe(1);
  const money=(await diag(page)).balance;expect(money).toBeGreaterThan(494);if(process.env.F150_SHOTS)await page.screenshot({path:process.env.F150_SHOTS+'/delivery.png'});
  await leave(page);const saved=(await row(page)).checkpoint;expect(saved.balance).toBe(money);expect(saved.poi.deliveries).toHaveLength(1);expect(saved.health).toBe(85);
  await play(page);expect((await diag(page)).balance).toBe(money);expect((await diag(page)).pois.delivery.completed).toHaveLength(1);
  await leave(page);await seed(page,{health:0,balance:100});await play(page);const respawn=await diag(page),hospital=respawn.pois.sites.find(p=>p.role==='hospital');expect(respawn.health).toBe(100);expect(respawn.balance).toBe(25);expect(Math.hypot(respawn.position.x-hospital.entrance.x,respawn.position.z-hospital.entrance.z)).toBeLessThan(3.3);await leave(page);expect(await page.evaluate(()=>localStorage.getItem('openvice.progress'))).toBe('sentinel-original');expect(errors).toEqual([]);
});


test('F150 purchase, persistent vehicle, refuel, repair and garage round-trip',async({page})=>{
  test.setTimeout(300000);const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.setViewportSize({width:960,height:600});await page.goto('/?inspect=1&save=1&missions=1&quality=low&backend=webgl2');
  await expect(page.locator('#scene-status')).toHaveAttribute('data-state','running',{timeout:60000});await page.keyboard.press('Escape');await B(page,'Exit').click();await B(page,'City editor (3D)').click();
  await page.getByLabel('City JSON file').setInputFiles({name:'service.city.json',mimeType:'application/json',buffer:Buffer.from(cityJSON(poiCity()))});await expect(page.getByLabel('City 3D viewport')).toHaveAttribute('data-terrain-ready','true',{timeout:60000});await B(page,'Save').click();await expect(page.locator('.city-editor__status')).toContainText('City saved');await B(page,'Main menu').click();
  await seed(page,{place:{x:-48,z:3.225,y:.25},balance:500,health:100});await play(page);
  await page.keyboard.press('e');await expect.poll(async()=>(await diag(page)).poiInterior,{timeout:60000}).toBe('d-dealer');await walkInside(page);await page.keyboard.press('e');const panel=page.getByRole('dialog',{name:'Point of interest services'});await expect(panel).toBeVisible({timeout:20000});
  await panel.getByRole('button',{name:/Buy Family Minivan/}).click();await expect(panel).toContainText('Cash $350');await panel.getByRole('button',{name:'Close (Esc)',exact:true}).click();await page.locator('.city-poi-interior__exit').click();await expect(page.getByLabel('POI interior')).toHaveCount(0,{timeout:30000});await leave(page);
  const rights=(await row(page)).checkpoint.poi.rights;expect(rights).toEqual([{placementId:'dealer-car',assetId:'legacy:minivan',siteId:'d-dealer',kind:'owned'}]);
  // Controlled fixture condition: restore the bought car at the actual fuel lane.
  await seed(page,{place:{x:-85,z:4.2,y:.25},vehicle:{placementId:'dealer-car',x:-85,z:1.5,y:.25,yaw:Math.PI/2,fuel:.35,integrity:.65}});await play(page);await page.keyboard.press('e');await expect.poll(async()=>(await diag(page)).driving,{timeout:20000}).toBe('dealer-car');await page.keyboard.press('e');await expect(panel).toBeVisible({timeout:15000});await panel.getByRole('button',{name:/Refuel to/}).click();await expect.poll(async()=>(await diag(page)).vehicle.fuel,{timeout:10000}).toBeGreaterThan(.95);if(process.env.F150_SHOTS)await page.screenshot({path:process.env.F150_SHOTS+'/fuel.png'});await panel.getByRole('button',{name:'Close (Esc)',exact:true}).click();
  const workshop=(await diag(page)).pois.sites.find(p=>p.role==='workshop');await teleport(page,workshop.road);await page.keyboard.press('e');await expect(panel).toBeVisible({timeout:15000});await panel.getByRole('button',{name:'Repair · $100',exact:true}).click();await expect.poll(async()=>(await diag(page)).vehicle.damage.integrity,{timeout:10000}).toBe(1);
  if(process.env.F150_SHOTS)await page.screenshot({path:process.env.F150_SHOTS+'/workshop.png'});
  await panel.getByRole('button',{name:'Store owned vehicle',exact:true}).click();await expect.poll(async()=>(await diag(page)).pois.progress.garage?.vehicle.placementId,{timeout:15000}).toBe('dealer-car');await expect.poll(async()=>(await diag(page)).driving,{timeout:10000}).toBeNull();
  await panel.getByRole('button',{name:'Retrieve stored vehicle',exact:true}).click();await expect.poll(async()=>(await diag(page)).pois.progress.garage,{timeout:15000}).toBeNull();await expect.poll(async()=>(await diag(page)).vehicles.some(v=>v.id==='dealer-car'&&v.damage.integrity===1),{timeout:10000}).toBe(true);
  await panel.getByRole('button',{name:'Close (Esc)',exact:true}).click();await leave(page);const saved=(await row(page)).checkpoint;expect(saved.poi.rights).toEqual(rights);expect(saved.poi.garage).toBeNull();expect(saved.vehicle.placementId).toBe('dealer-car');expect(errors).toEqual([]);
});


test('F150 authored coastal fishing spot casts and reels with shared controller without menu writes',async({page})=>{
  test.setTimeout(150000);const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.setViewportSize({width:960,height:600});await page.goto('/?inspect=1&quality=low&backend=webgl2');
  await expect(page.locator('#scene-status')).toHaveAttribute('data-state','running',{timeout:60000});await page.keyboard.press('Escape');await B(page,'Exit').click();await B(page,'City editor (3D)').click();await page.getByLabel('City JSON file').setInputFiles({name:'fish.city.json',mimeType:'application/json',buffer:Buffer.from(cityJSON(coastalPoiCity()))});await expect(page.getByLabel('City 3D viewport')).toHaveAttribute('data-terrain-ready','true',{timeout:60000});await B(page,'Play').click();await expect(page.getByRole('region',{name:'Custom map play'})).toBeVisible({timeout:60000});await expect.poll(async()=>(await diag(page)).pois?.sites?.length,{timeout:30000}).toBe(1);await page.keyboard.press('e');
  await expect.poll(async()=>(await diag(page)).pois.fishing?.stage,{timeout:40000,intervals:[50,100,150]}).toBe('bite');await page.keyboard.press('e');await expect.poll(async()=>(await diag(page)).pois.progress.fishCaught,{timeout:10000}).toBe(1);if(process.env.F150_SHOTS)await page.screenshot({path:process.env.F150_SHOTS+'/fishing.png'});await B(page,'Back to editor').click();await expect(page.getByLabel('City 3D viewport')).toBeVisible({timeout:60000});expect(await row(page)).toBeUndefined();expect(errors).toEqual([]);
});
