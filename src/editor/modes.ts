import type { QualityTier } from '../quality/index.ts';
import type { AssetRegistry } from '../assets/index.ts';
import { createEditHistory, createIslandDraft, loadIsland } from './map.ts';
import type { MapPreparation } from '../world/map-preparation.ts';
import { createLoadingSplash } from '../ui/loading-splash.ts';
import type { IslandDraft, MapStorage } from './map.ts';

type Options={host:HTMLElement; assets():AssetRegistry; storage():MapStorage|null; inspect:boolean; touch:boolean;
  forceWebGL:boolean; mapPreparation:MapPreparation; quality():QualityTier; title(message?:string):void};

export function createMapModes(options:Options) {
  const history=createEditHistory();
  let current:'editor'|'city'|'play'|null=null, version=0, draft:IslandDraft|undefined;
  let loadingAbort:AbortController|undefined;
  let editor:{dispose():void|Promise<void>}|undefined, play:{dispose():Promise<void>}|undefined;
  const originalChrome = options.host.ownerDocument.querySelectorAll<HTMLElement>('#game-notice, #developer-menu');
  function mark(active:boolean) {
    for (const element of originalChrome) element.classList.toggle('map-mode-hidden',active);
  }
  function safeStorage(){try{return options.storage();}catch {return null;}}
  async function close(){
    version++;current=null;mark(false);
    loadingAbort?.abort();loadingAbort=undefined;
    const activeEditor=editor;editor=undefined;const active=play;play=undefined;
    try{if(activeEditor)await activeEditor.dispose();}finally{if(active)await active.dispose();}
  }
  async function goTitle(){
    try{await close();options.title();}
    catch(error){options.title(String(error));}
  }
  async function edit(message?:string){
    const pending=close(), token=version; current='editor';mark(true);
    try{
      await pending;
      const {openMapEditor}=await import('./editor.ts');
      if(token!==version)return;
      if(!draft){try{draft=loadIsland(options.storage())??createIslandDraft();}catch {draft=createIslandDraft();message='The saved custom map could not be read. You can import a backup.';}}
      editor=openMapEditor(options.host,{
        map:draft,storage:safeStorage(),history,onChange(map){draft=map;},
        test(map){draft=map;void start(map,true);},exit(){void goTitle();},
      });
      if(message){
        const note=options.host.querySelector('.map-editor__status');
        if(note)note.textContent=message;
      }
    }catch(error){if(token===version){await close();options.title(String(error));}}
  }
  async function city(initialId?:string,initialMessage?:string){
    const pending=close(),token=version;current='city';mark(true);
    try{
      await pending;
      const {openCityEditor}=await import('./city-editor.ts');
      if(token!==version)return;
      editor=openCityEditor(options.host,{assets:options.assets(),forceWebGL:options.forceWebGL,quality:options.quality(),inspect:options.inspect,touch:options.touch,
        currentDraft:()=>draft??loadIsland(safeStorage())??createIslandDraft(),
        ...(initialId?{initialId}:{}),...(initialMessage?{initialMessage}:{}),test(map,id){void start(map,true,id);},exit(){void goTitle();}});
    }catch(error){if(token===version){await close();options.title(String(error));}}
  }
  async function start(map:IslandDraft,fromEditor:boolean,cityId?:string){
    const pending=close(), token=version;current='play';mark(true);
    const controller = new AbortController();
    loadingAbort = controller;
    const loading = createLoadingSplash(options.host);
    loading.show('Preparing custom island terrain…');
    try{
      await pending;
      const [{playCustomIsland}, prepared] = await Promise.all([import('./play.ts'),
        options.mapPreparation.prepare('custom:' + JSON.stringify(map), {kind:'custom',map}, controller.signal)]);
      if(token!==version)return;
      loading.show('Installing terrain and collision…');
      const session=await playCustomIsland({host:options.host,assets:options.assets(),map,prepared,forceWebGL:options.forceWebGL,
        inspect:options.inspect,touch:options.touch,quality:options.quality(),exit:()=>{if(cityId)void city(cityId);else if(fromEditor)void edit();else void goTitle();},
        onError:error=>{if(token===version)void close().then(()=>options.title(String(error)));}});
      if(token===version)play=session;
      else await session.dispose();
    }catch(error){
      if(token===version){
        const message=error instanceof Error?error.message:String(error);
        if(cityId)await city(cityId,message);
        else if(fromEditor)await edit(message);
        else{await close();options.title(message);}
      }
    }finally{
      if (loadingAbort === controller) loadingAbort = undefined;
      loading.dispose();
    }
  }
  async function saved(){
    try{
      const data=loadIsland(options.storage());
      if(!data){await edit('No saved custom map. Paint an island and save it here first.');return;}
      await start(data,false);
    }catch(error){await edit(error instanceof Error?error.message:'Could not read the custom map.');}
  }
  return {edit,city,saved,active:()=>current!==null,close};
}
