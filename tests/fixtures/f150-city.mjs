import { createCity, cityTilesPerSide, createCityHistory } from '../../src/editor/city.ts';
import { planRoads } from '../../src/editor/city-road-network.ts';
export const point=(x,z)=>({x,z});
export function poiCity({roads=true, disconnected=false}={}){
  const doc=createCity(512,'Service Bay',150,'f150-service-bay');doc.settings.traffic=false;
  for(let tz=0;tz<cityTilesPerSide(doc);tz++)for(let tx=0;tx<cityTilesPerSide(doc);tx++)doc.tiles.push({tx,tz,surfaces:[2,256],heights:Array(289).fill(.25)});
  if(roads){const history=createCityHistory();for(const path of disconnected?[[point(-100,0),point(-22,0)],[point(22,0),point(100,0)]]:[[point(-100,0),point(100,0)]]){const plan=planRoads(doc,[path],'local');if(plan.error)throw Error(plan.error);doc.nextId=Math.max(doc.nextId,plan.nextId);history.commit(doc,plan.ops);}}
  const add=(id,assetId,x,z,poi,role='static')=>doc.placements.push({id,assetId,point:point(x,z),yaw:0,scale:1,origin:'manual',parcelId:null,role,...(poi?{poi}:{})});
  add('a-shop','corner-shop-5aec8c',-12,13,'shop');add('b-market','corner-shop-5aec8c',15,13,'market');add('c-hospital','procedural-hospital-main',45,13,'hospital');add('d-dealer','procedural-dealership-showroom',-48,13,'dealer');add('e-workshop','procedural-workshop',70,13,'workshop');add('f-fuel','procedural-fuel-station',-85,17,'fuel');add('g-motel','legacy:house',-12,-15,'motel');add('h-police','procedural-police-hq',15,-15,'police');
  add('dealer-car','legacy:minivan',-48,4.7,undefined,'vehicle-spawn');add('ambulance','ambulance-van-29919a',45,4.6,undefined,'vehicle-spawn');add('job-car','legacy:pickup',70,5.8);add('player-car','legacy:minivan',-23,6,undefined,'vehicle-spawn');
  doc.placements.find(p=>p.id==='dealer-car').stockFor='d-dealer';doc.placements.find(p=>p.id==='dealer-car').yaw=Math.PI/2;doc.placements.find(p=>p.id==='ambulance').stockFor='c-hospital';doc.placements.find(p=>p.id==='ambulance').yaw=Math.PI/2;
  doc.spawn=point(-12,6);return doc;
}
export function coastalPoiCity(){
  const doc=createCity(512,'Fishing Bay',151,'f150-fishing-bay');doc.settings.traffic=false;
  for(let tz=0;tz<cityTilesPerSide(doc);tz++)for(let tx=0;tx<cityTilesPerSide(doc);tx++){
    const surfaces=[];for(let z=0;z<16;z++)for(let x=0;x<16;x++){const wx=(tx*16+x+.5)*4-256,v=wx<40?2:0;if(surfaces.at(-2)===v)surfaces[surfaces.length-1]++;else surfaces.push(v,1);}
    doc.tiles.push({tx,tz,surfaces,heights:Array(289).fill(.25)});
  }
  doc.placements.push({id:'fish-marker',assetId:'lifebuoy-on-a-post-57421b',point:point(36,0),yaw:0,scale:1,origin:'manual',parcelId:null,role:'static',poi:'fishing'});
  doc.spawn=point(38,0);return doc;
}
