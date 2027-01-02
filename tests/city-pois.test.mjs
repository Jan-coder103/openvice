import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createAssetRegistry } from '../src/assets/index.ts';
import { createEditorCatalog } from '../src/assets/catalog.ts';
import { cityJSON, createCityHistory, createCity } from '../src/editor/city.ts';
import { createCityStandingValidator } from '../src/editor/city-traffic.ts';
import { cityWorldSource } from '../src/editor/city-world-source.ts';
import { createCityPoiIndex, createPoiInterior, poiRolesFor } from '../src/editor/city-pois.ts';
import { createCityPoiLedger, freshCityPoiProgress } from '../src/editor/city-poi-progress.ts';
import { validateCityProgress } from '../src/editor/city-progress.ts';
import { createWallet } from '../src/gameplay/wallet.ts';
import { createDeliveries } from '../src/gameplay/deliveries.ts';
import { createEmergencyCalls } from '../src/gameplay/emergency.ts';
import { createVehicleJobs } from '../src/gameplay/vehicle-jobs.ts';
import { planRoads } from '../src/editor/city-road-network.ts';
import { poiCity, point, coastalPoiCity } from './fixtures/f150-city.mjs';
const manifest=JSON.parse(await readFile(new URL('../public/models/manifest.json',import.meta.url),'utf8'));
const catalog=createEditorCatalog(createAssetRegistry(manifest));
function compile(doc){const validator=createCityStandingValidator(doc,catalog);return createCityPoiIndex(doc,catalog,cityWorldSource(doc,validator.support,validator.solids),validator);}

test('F150 explicit role and inventory metadata are canonical, undoable and old maps remain decorative',()=>{
  const doc=poiCity(),original=doc.placements.find(p=>p.id==='a-shop'),history=createCityHistory();
  const json=JSON.parse(cityJSON(doc));assert.equal(json.placements.find(p=>p.id==='dealer-car').stockFor,'d-dealer');
  assert.equal(compile(json).sites.length,8);
  assert.ok(poiRolesFor(catalog,original).includes('shop'));assert.deepEqual(poiRolesFor(catalog,doc.placements.find(p=>p.id==='dealer-car')),[]);
  const {poi,...decorative}=original;history.commit(doc,[{kind:'placement',id:original.id,value:decorative}]);assert.equal(compile(doc).sites.length,7);history.undo(doc);assert.equal(compile(doc).sites.length,8);
});
test('F150 actual road fixture has reachable roles, stable jobs, explicit stock and safe room geometry',()=>{
  const doc=poiCity(),index=compile(doc),again=compile(doc);
  assert.equal(index.issues.length,0);assert.equal(index.sites.length,8);
  assert.deepEqual(index.deliveries,again.deliveries);assert.deepEqual(index.emergency,again.emergency);assert.deepEqual(index.vehicleJobs,again.vehicleJobs);
  assert.ok(index.deliveries.length>=12);assert.ok(index.emergency.length>0);assert.equal(index.vehicleJobs.length,1);
  assert.equal(index.inventoryOwner.get('dealer-car').id,'d-dealer');assert.equal(index.inventoryOwner.has('player-car'),false);assert.equal(index.inventoryOwner.get('ambulance').role,'hospital');
  const workshop=index.sites.find(p=>p.role==='workshop');assert.ok(workshop.bay);for(const site of index.sites){assert.ok(site.room?.boxes.length>8);assert.ok(site.road);const room=createPoiInterior(site);assert.deepEqual(room,site.room);}
});
test('F150 no-road map offers no delivery, vehicle or ambulance missions; ordinary shop/hospital still have safe entrances',()=>{
  const index=compile(poiCity({roads:false}));assert.equal(index.deliveries.length,0);assert.equal(index.emergency.length,0);assert.equal(index.vehicleJobs.length,0);
  assert.ok(index.sites.some(p=>p.role==='shop'));assert.ok(index.sites.some(p=>p.role==='hospital'));assert.ok(index.issues.some(p=>p.id==='f-fuel'));
  const water=createCity(512,'Water',150);water.placements.push({id:'wet',assetId:'corner-shop-5aec8c',point:point(0,0),yaw:0,scale:1,origin:'manual',parcelId:null,role:'static',poi:'shop'});assert.equal(compile(water).sites.length,0);
});
test('F150 shared mission controllers complete generated definitions, no rewards on cancelled or wrong vehicle',()=>{
  const index=compile(poiCity()),wallet=createWallet();const d=createDeliveries(index.deliveries,wallet.credit);const offer=d.objective();assert.equal(d.interact(offer.stop),true);assert.equal(d.cancel(),true);assert.equal(wallet.snapshot().balance,0);d.interact(offer.stop);d.interact(d.objective().stop);assert.ok(wallet.snapshot().balance>=offer.reward);const restored=createDeliveries(index.deliveries,wallet.credit,d.snapshot().completed);assert.equal(restored.objective().kind,'pickup');assert.deepEqual(restored.snapshot().completed,d.snapshot().completed);
  const e=createEmergencyCalls(index.emergency,wallet.credit);assert.equal(e.start(),true);assert.equal(e.interact(e.objective().stop,3),null);assert.equal(e.interact(e.objective().stop,0),'loaded');assert.equal(e.interact(e.objective().stop,0),'delivered');
  const v=createVehicleJobs(index.vehicleJobs,wallet.credit),job=index.vehicleJobs[0];assert.equal(v.accept(job,job.offer),true);assert.equal(v.boarded('wrong',1),false);assert.equal(v.boarded(job.siteId,2),true);assert.equal(v.handover(1,job.dropoff),false);assert.equal(v.handover(2,job.dropoff),true);
});
test('F150 ledger refuses unrelated stock/duplicate buys and round-trips owned, rented, garage and motel state',()=>{
  const index=compile(poiCity()),wallet=createWallet(2000);let changed=0;const ledger=createCityPoiLedger(index,undefined,wallet.spend,()=>changed++);
  assert.equal(ledger.acquire('player-car','legacy:minivan','d-dealer','owned'),false);assert.equal(wallet.snapshot().balance,2000);
  assert.equal(ledger.stockLocked('dealer-car','legacy:minivan'),true);assert.equal(ledger.acquire('dealer-car','legacy:minivan','d-dealer','owned'),true);assert.equal(ledger.acquire('dealer-car','legacy:minivan','d-dealer','owned'),false);assert.equal(wallet.snapshot().balance,1850);assert.equal(ledger.stockLocked('dealer-car','legacy:minivan'),false);
  const v={placementId:'dealer-car',x:-48,z:5,y:.25,yaw:0,fuel:.4,integrity:.7};assert.equal(ledger.store('e-workshop','legacy:minivan',v),true);assert.equal(ledger.buyMotel('g-motel'),true);assert.equal(ledger.buyMotel('g-motel'),false);assert.equal(wallet.snapshot().balance,350);ledger.catchFish();ledger.deliver('job-car');ledger.syncJobs(['city:a-shop:b-market'],1,1);
  const checkpoint={version:2,cityId:'test',revision:1,place:null,balance:350,health:100,dayOffset:100,updatedAt:123,vehicle:null,poi:ledger.state()};assert.deepEqual(validateCityProgress(checkpoint,'test').poi,checkpoint.poi);
  const reopened=createCityPoiLedger(index,checkpoint.poi,wallet.spend,()=>{});assert.deepEqual(reopened.garage().vehicle,v);assert.ok(reopened.motelOwned('g-motel'));assert.ok(reopened.delivered('job-car'));assert.equal(reopened.retrieve('d-dealer'),null);assert.deepEqual(reopened.retrieve('e-workshop').vehicle,v);reopened.reset();assert.deepEqual(reopened.state(),freshCityPoiProgress());assert.ok(changed>=4);
});
test('F150 disconnected roads do not generate jobs across unrelated islands',()=>{
  const doc=poiCity({disconnected:true});const index=compile(doc);for(const d of index.deliveries)assert.ok(!(d.pickup.x<0&&d.dropoff.x>0)&&!(d.pickup.x>0&&d.dropoff.x<0));
});

test('F150 explicit rental has one contract, requires matching service to return, and cannot enter garage',()=>{
  const index=compile(poiCity()),wallet=createWallet(100);const ledger=createCityPoiLedger(index,undefined,wallet.spend,()=>{});
  assert.equal(ledger.acquire('dealer-car','legacy:minivan','d-dealer','rented'),true);assert.equal(wallet.snapshot().balance,70);assert.equal(ledger.acquire('dealer-car','legacy:minivan','d-dealer','rented'),false);
  assert.equal(ledger.store('e-workshop','legacy:minivan',{placementId:'dealer-car',x:0,z:0,yaw:0,fuel:1,integrity:1}),false);
  assert.equal(ledger.returnRental('dealer-car','legacy:minivan','c-hospital'),false);assert.equal(ledger.returnRental('dealer-car','legacy:minivan','d-dealer'),true);assert.equal(ledger.stockLocked('dealer-car','legacy:minivan'),true);
});

test('F150 fishing finds a dry stand and actual local water; inland decoration is not a fishing site',()=>{
 const doc=coastalPoiCity(),index=compile(doc);assert.equal(index.fishing.length,1);const spot=index.fishing[0];assert.ok(spot.stand.x<40&&spot.water.x>=40);assert.equal(spot.waterY,.085);
 const dry=poiCity({roads:false});dry.placements.push({id:'inland-fish',assetId:'lifebuoy-on-a-post-57421b',point:point(0,40),yaw:0,scale:1,origin:'manual',parcelId:null,role:'static',poi:'fishing'});assert.equal(compile(dry).fishing.length,0);
});

test('F150 one-way POI stops respect travel direction and only allow upstream travel through a real loop',()=>{
  const doc=poiCity();
  for(const edge of doc.roadEdges)edge.profile='one-way';
  const oneWay=compile(doc),route=(index,from,to)=>index.deliveries.some(d=>d.id===`city:${from}:${to}`);
  assert.equal(oneWay.issues.length,0);
  assert.equal(route(oneWay,'a-shop','b-market'),true);
  assert.equal(route(oneWay,'b-market','a-shop'),false);
  assert.equal(oneWay.vehicleJobs.length,0);
  assert.equal(oneWay.emergency.length,0);
  const history=createCityHistory();
  for(const path of [[point(100,0),point(130,70)],[point(130,70),point(-130,70)],[point(-130,70),point(-100,0)]]){
    const plan=planRoads(doc,[path],'one-way',p=>catalog.get(p.assetId)?.footprint??null);assert.equal(plan.error,null);
    doc.nextId=Math.max(doc.nextId,plan.nextId);history.commit(doc,plan.ops);
  }
  const loop=compile(doc);
  assert.equal(route(loop,'b-market','a-shop'),true);
  assert.equal(loop.vehicleJobs.length,1);
  assert.ok(loop.emergency.length>0);
});
