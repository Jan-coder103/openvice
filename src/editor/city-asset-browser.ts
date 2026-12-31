import type { EditorCatalog, CatalogRole } from '../assets/catalog.ts';
import { LEGACY_OBJECT_ASSETS, objectEntry, objectLabel, scaleVariants, searchObjects } from './city-objects.ts';
import type { Placement } from './city.ts';

export const ASSET_PREFERENCES_KEY = 'openvice.city-editor.asset-browser.v1';
export const ASSET_PAGE_SIZE = 16;
export const RECENT_LIMIT = 24;
export type AssetPreferences = { version: 1; favorites: string[]; recent: string[] };
export type AssetView = 'all' | 'favorites' | 'recent';
export const emptyAssetPreferences = (): AssetPreferences => ({version:1,favorites:[],recent:[]});

export function readAssetPreferences(raw: string | null, catalog: EditorCatalog): AssetPreferences {
  if (!raw || raw.length > 65536) return emptyAssetPreferences();
  try {
    const data=JSON.parse(raw);
    if(data?.version!==1)return emptyAssetPreferences();
    const ids=(values:unknown,limit:number)=>Array.isArray(values)?[...new Set(values.filter((v):v is string=>typeof v==='string'&&!!objectEntry(catalog,v)))].slice(0,limit):[];
    return {version:1,favorites:ids(data.favorites,catalog.entries.length+Object.keys(LEGACY_OBJECT_ASSETS).length),recent:ids(data.recent,RECENT_LIMIT)};
  }catch{return emptyAssetPreferences();}
}
export function favoriteAsset(prefs:AssetPreferences,id:string):AssetPreferences{
  return {...prefs,favorites:prefs.favorites.includes(id)?prefs.favorites.filter(v=>v!==id):[...prefs.favorites,id]};
}
export function useAsset(prefs:AssetPreferences,id:string):AssetPreferences{
  return {...prefs,recent:[id,...prefs.recent.filter(v=>v!==id)].slice(0,RECENT_LIMIT)};
}
export function browserAssets(catalog:EditorCatalog,prefs:AssetPreferences,view:AssetView,query='',category='',role=''){
  const legacy=Object.keys(LEGACY_OBJECT_ASSETS).filter(id=>{
    const e=objectEntry(catalog,id);
    return !!e&&(!category||e.category===category)&&(!role||role==='static')
      &&query.toLowerCase().trim().split(/\s+/).every(word=>(id+' '+objectLabel(catalog,id)+' '+e.category+' legacy').toLowerCase().includes(word));
  });
  const term=query.trim().toLowerCase();
  const rank=(id:string,label:string)=>!term?0:id.toLowerCase()===term?0:label.toLowerCase()===term?1:
    label.toLowerCase().startsWith(term)?2:label.toLowerCase().includes(term)?3:4;
  const real=searchObjects(catalog,query,category||undefined,(role||undefined) as CatalogRole|undefined)
    .sort((a,b)=>rank(a.id,a.label)-rank(b.id,b.label)
      ||(term?a.label.length-b.label.length:0)
      ||a.category.localeCompare(b.category,'en')||a.label.localeCompare(b.label,'en')||a.id.localeCompare(b.id,'en')).map(e=>e.id);
  const all=[...legacy,...real];
  if(view==='all')return all;
  const matches=new Set(all);
  return (view==='favorites'?prefs.favorites:prefs.recent).filter(id=>matches.has(id));
}
export function assetPage(ids:readonly string[],requested:number){
  const count=Math.max(1,Math.ceil(ids.length/ASSET_PAGE_SIZE));
  const page=Math.max(0,Math.min(count-1,Math.floor(requested)||0));
  return {page,count,ids:ids.slice(page*ASSET_PAGE_SIZE,(page+1)*ASSET_PAGE_SIZE)};
}

/** Read-only eyedropper; never copy protected per-site geometry or unknown IDs. */
export function sampleAsset(catalog:EditorCatalog,placement:Placement|undefined){
  if(!placement)return {error:'Click a placed object.'} as const;
  if(placement.authored?.detail||placement.authored?.facade
    ||placement.authored?.axisScale?.some(n=>n!==1))
    return {error:'This fixed or fitted authored object has no identical placeable catalog variant.'} as const;
  const entry=objectEntry(catalog,placement.assetId);
  if(!entry||entry.source.kind!=='model')return {error:'This object has no available catalog model.'} as const;
  const role=placement.role==='road-fixture'?'static':placement.role as CatalogRole;
  if(!entry.roles.includes(role))return {error:'This placed role cannot be reused.'} as const;
  if(!scaleVariants(entry).includes(placement.scale)||(placement.assetId.startsWith('legacy:')&&placement.scale!==1))
    return {error:'This placed scale is not a supported catalog variant.'} as const;
  return {assetId:placement.assetId,role,scale:placement.scale,yaw:placement.yaw} as const;
}
