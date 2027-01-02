import type { CityProgressVehicle } from './city-progress.ts';
import type { CityPoiIndex } from './city-pois.ts';
import { dealerPrice, payDealerPrice } from '../gameplay/dealership.ts';
import { applyMarinaAction, applyJetSkiAction, MARINA_PRICES } from '../gameplay/marina-charter.ts';
import { applyMotelPurchase } from '../gameplay/motel.ts';
import { isCatchCount } from '../gameplay/fishing.ts';
import { vehicleDefinitionFor } from '../vehicles/definitions.ts';
export type CityVehicleRight = {placementId:string; assetId:string; siteId:string; kind:'owned'|'rented'};
export type CityGarageSlot = {siteId:string; assetId:string; vehicle:CityProgressVehicle};
export type CityPoiProgress = { deliveries:string[]; emergencyCompleted:number; emergencyBestChain:number; fishCaught:number; vehicleJobs:string[]; motels:string[]; rights:CityVehicleRight[]; garage:CityGarageSlot|null };
export const freshCityPoiProgress=():CityPoiProgress=>({deliveries:[],emergencyCompleted:0,emergencyBestChain:0,fishCaught:0,vehicleJobs:[],motels:[],rights:[],garage:null});
const rec=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const id=(v:unknown):v is string=>typeof v==='string'&&v.length>0&&v.length<=160&&/^[a-z0-9:_-]+$/i.test(v);
const count=(v:unknown)=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0&&v<=999999?v:0;
function ids(v:unknown,limit:number):string[]{return Array.isArray(v)?[...new Set(v.filter(id))].slice(0,limit):[];}
export function readCityPoiProgress(raw:unknown,vehicle:(v:unknown)=>CityProgressVehicle|null):CityPoiProgress {
  const value=freshCityPoiProgress();if(!rec(raw))return value;
  value.deliveries=ids(raw.deliveries,2048);value.vehicleJobs=ids(raw.vehicleJobs,2048);value.motels=ids(raw.motels,256);value.emergencyCompleted=count(raw.emergencyCompleted);value.emergencyBestChain=Math.min(value.emergencyCompleted,count(raw.emergencyBestChain));value.fishCaught=isCatchCount(raw.fishCaught)?raw.fishCaught:0;
  const seen=new Set<string>();if(Array.isArray(raw.rights))for(const r of raw.rights.slice(0,256))if(rec(r)&&id(r.placementId)&&id(r.siteId)&&id(r.assetId)&&(r.kind==='owned'||r.kind==='rented')&&!seen.has(r.placementId)){seen.add(r.placementId);value.rights.push({placementId:r.placementId,assetId:r.assetId,siteId:r.siteId,kind:r.kind});}
  if(rec(raw.garage)&&id(raw.garage.siteId)&&id(raw.garage.assetId)){const {siteId,assetId}=raw.garage;const v=vehicle(raw.garage.vehicle);if(v&&value.rights.some(r=>r.kind==='owned'&&r.placementId===v.placementId&&r.assetId===assetId))value.garage={siteId,assetId,vehicle:v};}
  return value;
}
/** Per-map ledger: revalidate IDs against current authored services and assets,
 * never pay before validating eligibility; caller persists with wallet via CAS. */
export function createCityPoiLedger(index:CityPoiIndex,restored:CityPoiProgress|undefined,spend:(n:number)=>boolean,changed:()=>void){
  const state=structuredClone(restored??freshCityPoiProgress());
  const sites=new Map(index.sites.map(p=>[p.id,p]));
  const validRight=(r:CityVehicleRight)=>{const owner=sites.get(r.siteId);return !!owner&&(owner.role==='dealer'||owner.role==='marina')&&index.placementAssets.get(r.placementId)===r.assetId;};
  // Ownership remains valid when moving a vehicle within the same stock site;
  // deleting/reassigning its role can never grant a new unrelated asset.
  state.rights=state.rights.filter(validRight);
  state.motels=state.motels.filter(id=>sites.get(id)?.role==='motel');
  if(state.garage&&(!state.rights.some(r=>r.kind==='owned'&&r.placementId===state.garage!.vehicle.placementId&&r.assetId===state.garage!.assetId)||sites.get(state.garage.siteId)?.role!=='workshop'))state.garage=null;
  const deliveredIds=new Set(state.vehicleJobs);
  const right=(placementId:string,assetId:string)=>state.rights.find(r=>r.placementId===placementId&&r.assetId===assetId);
  function price(assetId:string,kind:'owned'|'rented'){
    const def=vehicleDefinitionFor(assetId);if(!def)return null;
    if(def.medium==='water')return def.kind==='jet-ski'?(kind==='rented'?MARINA_PRICES.jetSkiRent:null):kind==='owned'?MARINA_PRICES.buy:MARINA_PRICES.rent;
    return dealerPrice(def.id,kind);
  }
  return {
    state:()=>structuredClone(state),right,price,
    delivered(placementId:string){return deliveredIds.has(placementId);},
    deliver(placementId:string){if(!deliveredIds.has(placementId)){deliveredIds.add(placementId);state.vehicleJobs.push(placementId);changed();}},
    garageId:()=>state.garage?.vehicle.placementId,
    stockLocked(placementId:string,assetId:string){const owner=index.inventoryOwner.get(placementId);return !!owner&&(owner.role==='dealer'||owner.role==='marina')&&!right(placementId,assetId);},
    acquire(placementId:string,assetId:string,siteId:string,kind:'owned'|'rented'){
      const site=index.inventoryOwner.get(placementId);const amount=price(assetId,kind);if(!site||site.id!==siteId||index.inventoryAssets.get(placementId)!==assetId||!['dealer','marina'].includes(site.role)||amount===null||right(placementId,assetId)||state.rights.length>=256)return false;
      const def=vehicleDefinitionFor(assetId)!;
      const paid=def.kind==='jet-ski'?applyJetSkiAction(false,'rent-jet-ski',spend).ok:def.medium==='water'?applyMarinaAction(null,kind==='owned'?'buy':'rent',spend).ok:payDealerPrice(def.id,kind,spend);
      if(!paid)return false;state.rights.push({placementId,assetId,siteId,kind});changed();return true;
    },
    returnRental(placementId:string,assetId:string,siteId:string){const r=right(placementId,assetId);if(r?.kind!=='rented'||r.siteId!==siteId)return false;state.rights=state.rights.filter(x=>x!==r);changed();return true;},
    motelOwned(siteId:string){return state.motels.includes(siteId);},
    buyMotel(siteId:string){if(sites.get(siteId)?.role!=='motel')return false;const result=applyMotelPurchase(state.motels.includes(siteId),spend);if(!result.ok)return false;state.motels.push(siteId);changed();return true;},
    store(siteId:string,assetId:string,vehicle:CityProgressVehicle){if(state.garage||sites.get(siteId)?.role!=='workshop'||right(vehicle.placementId,assetId)?.kind!=='owned'||vehicleDefinitionFor(assetId)?.medium!=='land')return false;state.garage={siteId,assetId,vehicle:{...vehicle}};changed();return true;},
    garage:()=>state.garage?structuredClone(state.garage):null,
    retrieve(siteId:string){if(!state.garage||state.garage.siteId!==siteId)return null;const slot=state.garage;state.garage=null;changed();return slot;},
    syncJobs(deliveries:readonly string[],completed:number,bestChain:number){state.deliveries=[...deliveries].slice(0,2048);state.emergencyCompleted=completed;state.emergencyBestChain=bestChain;},
    catchFish(){if(state.fishCaught<999999){state.fishCaught++;changed();}},
    reset(){Object.assign(state,freshCityPoiProgress());deliveredIds.clear();changed();},
  };
}
