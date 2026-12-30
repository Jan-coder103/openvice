import type { QualityTier } from '../quality/index.ts';
import type { AssetRegistry } from '../assets/index.ts';
import { loadIsland } from './map.ts';
import type { MapStorage } from './map.ts';

type Options={host:HTMLElement; assets():AssetRegistry; storage():MapStorage|null; inspect:boolean; touch:boolean;
  forceWebGL:boolean; quality():QualityTier; title(message?:string):void};

/** City Editor 2.0 owns the only custom-map authoring/play session. Old
 * localStorage v1 maps remain read-only migration sources. */
export function createMapModes(options:Options) {
  let active=false,version=0;
  let editor:{dispose():void|Promise<void>}|undefined;
  const originalChrome=options.host.ownerDocument.querySelectorAll<HTMLElement>('#game-notice, #developer-menu');
  function mark(enabled:boolean){
    for(const element of originalChrome)element.classList.toggle('map-mode-hidden',enabled);
  }
  async function close(){
    version++;active=false;mark(false);
    const previous=editor;editor=undefined;await previous?.dispose();
  }
  async function goTitle(){
    try{await close();options.title();}
    catch(error){options.title(String(error));}
  }
  async function city(){
    const pending=close(),token=version;active=true;mark(true);
    try{
      await pending;
      const {openCityEditor}=await import('./city-editor.ts');
      if(token!==version)return;
      editor=openCityEditor(options.host,{assets:options.assets(),forceWebGL:options.forceWebGL,quality:options.quality(),
        inspect:options.inspect,touch:options.touch,legacyDraft:()=>loadIsland(options.storage()),exit(){void goTitle();}});
    }catch(error){if(token===version){await close();options.title(String(error));}}
  }
  return {city,active:()=>active,close};
}
