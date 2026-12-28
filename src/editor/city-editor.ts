import './city-editor.css';
import { CITY_BYTE_LIMIT, CITY_LIMITS, CITY_PRESETS, cityJSON, createCity, createCityHistory, migrateIslandDraft, mintId } from './city.ts';
import type { CityDocument, CityOp } from './city.ts';
import { browserCityRepository } from './city-store.ts';
import { createCityStage } from './city-stage.ts';
import type { CityStage } from './city-stage.ts';
import { legacyTestIsland, starterLandOps, cityGround } from './city-view-data.ts';
import { readIslandJSON, clearGround } from './map.ts';
import { propContains } from './terrain.ts';
import type { IslandDraft } from './map.ts';
import type { AssetRegistry } from '../assets/index.ts';
import type { QualityTier } from '../quality/index.ts';
import type { Point } from '../world/island.ts';

type Tool='select'|'land'|'spawn'|'place'|'demolish';
type Category='Terrain'|'Roads'|'Zones'|'Objects'|'Demolish';
type Options={assets:AssetRegistry;forceWebGL:boolean;quality:QualityTier;currentDraft():IslandDraft;
  initialId?:string;initialMessage?:string;test(map:IslandDraft,id:string):void;exit():void};

/** F134 city-building shell. New tool families extend this controller in F135–F138. */
export function openCityEditor(host:HTMLElement,options:Options){
  const repo=browserCityRepository();
  const el=<K extends keyof HTMLElementTagNameMap>(tag:K,text?:string)=>{
    const node=document.createElement(tag);if(text!==undefined)node.textContent=text;return node;
  };
  const root=el('section');root.className='city-editor';root.setAttribute('aria-label','OpenVice 3D city editor');
  const top=el('header');top.className='city-editor__top';
  const brand=el('strong','OPENVICE');const title=el('span','CITY BUILDER / 3D');title.className='city-editor__brand';
  const name=el('input');name.setAttribute('aria-label','City name');name.maxLength=64;name.disabled=true;
  const stageHost=el('div');stageHost.className='city-editor__stage';
  const library=el('section');library.className='city-editor__library';library.setAttribute('aria-label','Open cities');
  const footer=el('footer');footer.className='city-editor__bottom';
  const tools=el('nav');tools.className='city-editor__tools';tools.setAttribute('aria-label','City tools');
  const status=el('output');status.className='city-editor__status';status.setAttribute('role','status');
  const stats=el('small');stats.className='city-editor__stats';
  const hints=el('div','WASD / middle drag · Pan     Right drag · Orbit & pitch     Wheel · Zoom');hints.className='city-editor__hints';
  const info=el('div','Choose or create a city');info.className='city-editor__info';
  const resume=el('button','Return to editor');resume.type='button';resume.className='city-editor__return';resume.hidden=true;
  let doc:CityDocument|undefined,stage:CityStage|undefined,history=createCityHistory(),dead=false,busy=false;
  let tool:Tool='select',category:Category|null=null,model='legacy:house',yaw=0,selected:string|null=null,hover:Point|null=null;
  let saveTimer=0,saveQueue=Promise.resolve(),savedRevision=0,queuedRevision=0,saveFailed=false,stageToken=0;
  let radius=32;let opening:Promise<void>|undefined;
  const note=(message:string,bad=false)=>{if(!dead){status.textContent=message;status.dataset.state=bad?'error':'ready';}};
  const fail=(error:unknown)=>note(error instanceof Error?error.message:String(error),true);
  const button=(label:string,action:()=>void|Promise<void>)=>{
    const b=el('button',label);b.type='button';b.addEventListener('click',()=>{try{void Promise.resolve(action()).catch(fail);}catch(error){fail(error);}});return b;
  };
  const saveLabel=el('small','No city');
  function queueSave(){
    window.clearTimeout(saveTimer);
    if(!doc||doc.revision===queuedRevision&&!saveFailed)return saveQueue;
    const snapshot=structuredClone(doc);queuedRevision=snapshot.revision;saveFailed=false;
    saveQueue=saveQueue.catch(()=>{}).then(async()=>{
      try{await repo.save(snapshot);if(doc?.id===snapshot.id){savedRevision=snapshot.revision;saveFailed=false;saveLabel.textContent=savedRevision===doc.revision?'Saved · rev '+savedRevision:'Saving…';}}
      catch(error){if(doc?.id===snapshot.id&&queuedRevision===snapshot.revision)queuedRevision=savedRevision;saveFailed=true;saveLabel.textContent='Save failed';fail(error);throw error;}
    });
    // Report here, but retain the rejection for explicit save/open/leave.
    void saveQueue.catch(()=>{});
    return saveQueue;
  }
  function autosave(){saveLabel.textContent='Unsaved changes';window.clearTimeout(saveTimer);
    saveTimer=window.setTimeout(()=>{void queueSave().catch(()=>{});},400);}
  function refresh(){
    if(!doc)return;
    name.value=doc.name;name.disabled=false;
    undo.disabled=!history.canUndo();redo.disabled=!history.canRedo();
    save.disabled=backup.disabled=preview.disabled=!stage;
    const legacy=legacyTestIsland(doc);
    testMap.disabled=!stage||!legacy||!legacy.spawn||!clearGround(legacy,legacy.spawn)||legacy.props.some(p=>propContains(p,legacy.spawn!,.55));
    testMap.title=legacy?'Requires a clear start point':'Full v2 gameplay arrives in F139. Legacy Map editor can still test its drafts.';
    info.textContent=doc.name+' · '+doc.extent+' × '+doc.extent+' m · '+doc.placements.length+' objects';
    if(stage){
      const s=stage.stats();
      stats.textContent=stage.backend.toUpperCase()+' · '+s.tiles+' detail chunks · '+s.models+' models · '+s.plants+' trees'+(s.loading?' · '+s.loading+' loading':'')+
        (s.skipped?' · '+s.skipped+' outside preview or unsupported':'')+(s.failed?' · '+s.failed+' unavailable':'')+(s.deferredRoads?' · '+s.deferredRoads+' road previews deferred':'');
      root.dataset.compiled=String(s.compiled.compiled);root.dataset.retainedBytes=String(s.compiled.retainedBytes);
    }
    const selectedModel=doc.placements.find(p=>p.id===selected);
    root.dataset.selected=selected??'';root.dataset.revision=String(doc.revision);
    root.dataset.placements=String(doc.placements.length);
    if(selectedModel)info.textContent+=' · Selected '+selectedModel.assetId;
  }
  function commit(ops:CityOp[],geometry=false){
    if(!doc||!ops.length)return;
    const affected=history.commit(doc,ops);stage?.updateDocument(doc,geometry,affected);autosave();refresh();
  }
  function restore(way:'undo'|'redo'){
    if(!doc)return;
    const keys=history[way](doc);if(keys===null)return;
    selected=null;stage?.select(null);stage?.updateDocument(doc,true,keys);autosave();refresh();note(way==='undo'?'Undone.':'Redone.');
  }
  const undo=button('Undo',()=>restore('undo')),redo=button('Redo',()=>restore('redo'));
  undo.disabled=redo.disabled=true;
  const save=button('Save',async()=>{await queueSave();note('City saved in this browser.');});
  const backup=button('Export',()=>{
    if(!doc)return;const url=URL.createObjectURL(new Blob([cityJSON(doc)],{type:'application/json'})),a=el('a');
    a.href=url;a.download=(doc.name.toLowerCase().replace(/[^a-z0-9]+/g,'-')||'city')+'.city.json';a.click();window.setTimeout(()=>URL.revokeObjectURL(url),30_000);
  });
  const preview=button('Preview',()=>{if(!stage)return;cancel();root.classList.add('city-editor--preview');resume.hidden=false;resume.focus();note('Visual preview. Full v2 gameplay is F139.');});
  resume.addEventListener('click',()=>{root.classList.remove('city-editor--preview');resume.hidden=true;stage?.canvas.focus();});
  const testMap=button('Test map',async()=>{
    if(!doc)return;const map=legacyTestIsland(doc);
    if(!map||!map.spawn||!clearGround(map,map.spawn)||map.props.some(p=>propContains(p,map.spawn!,.55)))return;
    await queueSave();options.test(map,doc.id);
  });
  const leave=button('Main menu',async()=>{await queueSave();options.exit();});
  const cities=button('Cities',async()=>{await queueSave();library.hidden=!library.hidden;if(!library.hidden)await list();});
  const overview=button('Overview',()=>{stage?.overview();stage?.canvas.focus();});
  const topView=button('Top down',()=>{stage?.top();stage?.canvas.focus();});
  save.disabled=backup.disabled=testMap.disabled=preview.disabled=true;
  name.addEventListener('change',()=>{if(!doc)return;const value=name.value.trim()||'New city';if(value!==doc.name)commit([{kind:'meta',name:value,settings:doc.settings}]);});
  top.append(brand,title,name,saveLabel,cities,save,backup,undo,redo,overview,topView,preview,testMap,leave);
  const newName=el('input');newName.placeholder='City name';newName.maxLength=64;newName.setAttribute('aria-label','New city name');
  const size=el('select');size.setAttribute('aria-label','City size');
  for(const extent of CITY_PRESETS){const opt=el('option',extent+' × '+extent+' m');opt.value=String(extent);size.append(opt);}
  const rows=el('div');rows.className='city-editor__list';
  const create=button('Create city',async()=>{if(busy)return;await queueSave();const next=await repo.create(createCity(Number(size.value) as typeof CITY_PRESETS[number],newName.value.trim()||'New city'));await open(next);});
  const migrate=button('Migrate saved island',async()=>{if(busy)return;await queueSave();await open(await repo.create(migrateIslandDraft(options.currentDraft())));});
  const file=el('input');file.type='file';file.accept='.json,application/json';file.hidden=true;file.setAttribute('aria-label','City JSON file');
  const importButton=button('Import JSON',()=>file.click());
  file.addEventListener('change',()=>{const f=file.files?.[0];file.value='';if(!f||busy)return;
    void (async()=>{if(f.size>CITY_BYTE_LIMIT)throw Error('City file is too large (16 MB maximum).');await queueSave();const text=await f.text();
      let next:CityDocument;try{next=await repo.importJSON(text);}catch(error){
        try{next=await repo.create(migrateIslandDraft(readIslandJSON(text)));}catch{throw error;}
      }await open(next);})().catch(fail);
  });
  const libraryRow=el('div');libraryRow.className='city-editor__new';libraryRow.append(newName,size,create,migrate,importButton,file);
  library.append(el('h2','Your cities'),el('p','Create a water-first city or open a saved map. The original island is never overwritten.'),libraryRow,rows);
  async function list(){
    const cities=await repo.list();if(dead)return;
    rows.replaceChildren(...cities.map(city=>button(city.name+' · '+city.extent+' m',async()=>{if(busy)return;await queueSave();const loaded=await repo.load(city.id);if(!loaded)throw Error('City not found.');
      await open(loaded.doc);if(loaded.recovered)note('Recovered from the previous saved revision.');})));
    if(!cities.length)rows.append(el('p','No cities yet.'));
  }
  function cancel(){
    tool='select';category=null;selected=null;hover=null;stage?.clearGhost();stage?.select(null);stage?.hover(null);renderTools();refresh();note('Selection cleared.');
  }
  function choose(next:Tool){
    tool=next;selected=null;stage?.select(null);stage?.hover(null);stage?.clearGhost();
    if(next==='place')void stage?.preview(model);
    renderTools();
    note(next==='land'?'Click water to add a sand patch. Full terrain brushes arrive in F135.':next==='place'?'Move over dry, clear ground. Click to place. R rotates, Esc cancels.':next==='spawn'?'Click dry ground to place the start point.':next==='demolish'?'Select an object, then confirm removal.':'Click an object to select; drag to pan.');
  }
  const categories:Category[]=['Terrain','Roads','Zones','Objects','Demolish'];
  function renderTools(){
    const active=!!stage;
    const controls:HTMLElement[]=[];
    const b=(label:string,fn:()=>void,pressed?:boolean)=>{
      const element=button(label,fn);element.disabled=!active;
      if(pressed!==undefined)element.setAttribute('aria-pressed',String(pressed));
      return element;
    };
    if(!category){
      controls.push(b('Select',()=>choose('select'),tool==='select'),...categories.map((cat,i)=>{
        const item=b(cat,()=>{category=cat;choose(cat==='Demolish'?'demolish':'select');},false);
        item.dataset.category=cat;item.dataset.icon=['▲','⇄','▦','◇','×'][i]!;item.setAttribute('aria-label',cat);return item;
      }));
    }else{
      controls.push(b('← Tools',()=>{category=null;choose('select');}),el('strong',category));
      if(category==='Terrain'){
        controls.push(b('Add land',()=>choose('land'),tool==='land'),b('Start point',()=>choose('spawn'),tool==='spawn'));
        const range=el('input');range.type='range';range.min='8';range.max='48';range.step='4';range.value=String(radius);range.setAttribute('aria-label','Land stamp radius');
        const label=el('label','Radius '+radius+' m');label.append(range);range.addEventListener('input',()=>{radius=Number(range.value);label.firstChild!.textContent='Radius '+radius+' m';});
        if(tool==='land')controls.push(label);
      }else if(category==='Objects'){
        controls.push(b('Select object',()=>choose('select'),tool==='select'));
        for(const entry of stage?.assets??[])controls.push(b(entry.label,()=>{model=entry.id;choose('place');},tool==='place'&&model===entry.id));
        if(tool==='place')controls.push(b('Rotate 15°',()=>rotate()));
      }else if(category==='Demolish'){
        controls.push(b('Pick object',()=>choose('demolish'),tool==='demolish'));
        const del=b('Remove selected',()=>remove());del.disabled=!selected;controls.push(del);
      }else controls.push(el('span',category==='Roads'?'Road construction and upgrades arrive in F136.':'Zoning and automatic growth arrive in F138.'));
    }
    controls.push(b('Cancel / Esc',cancel));tools.replaceChildren(...controls);
  }
  function rotate(){yaw=(yaw+Math.PI/12)%(Math.PI*2);if(hover&&stage)stage.showGhost(hover,yaw,stage.canPlace(model,hover,yaw));}
  function remove(){
    if(!doc||!selected)return;
    const p=doc.placements.find(p=>p.id===selected);
    if(!p||p.parcelId||p.origin!=='manual'){note('Generated or parcel-bound objects are protected until zoning tools are available.',true);return;}
    commit([{kind:'placement',id:p.id,value:null}]);selected=null;stage?.select(null);renderTools();note('Object removed. Undo restores it.');
  }
  function pickAt(event:PointerEvent,apply:boolean){
    if(!stage||!doc||root.classList.contains('city-editor--preview'))return;
    const hit=stage.pick(event.clientX,event.clientY);hover=hit.point&&Math.abs(hit.point.x)<doc.extent/2&&Math.abs(hit.point.z)<doc.extent/2?hit.point:null;
    if(tool==='place'){
      const valid=!!hover&&stage.canPlace(model,hover,yaw);
      stage.showGhost(hover,yaw,valid);
      root.dataset.ghost=stage.ghostReady()?(valid?'valid':'invalid'):'loading';
      if(apply){
        if(!hover||!valid||!stage.ghostReady()){note('Placement requires a loaded model and clear, level, dry ground.',true);return;}
        if(doc.placements.length>=CITY_LIMITS.placements){note('Placement limit reached.',true);return;}
        let id=mintId(doc,'place');while(doc.placements.some(p=>p.id===id)||doc.roadNodes.some(p=>p.id===id)||doc.roadEdges.some(p=>p.id===id)||doc.zones.some(p=>p.id===id)||doc.parcels.some(p=>p.id===id))id=mintId(doc,'place');
        commit([{kind:'placement',id,value:{id,assetId:model,point:hover,yaw,scale:1,origin:'manual',parcelId:null,role:'static'}}]);note('Object placed. Undo removes it.');
      }
    }else if(apply&&tool==='land'&&hover){const ops=starterLandOps(doc,hover,radius);if(ops.length){commit(ops,true);note('Land stamp added. Undo restores the previous terrain.');}else note('No land changed.');}
    else if(apply&&tool==='spawn'&&hover){if(cityGround(doc,hover).surface==='water'){note('Start point requires dry land.',true);return;}commit([{kind:'spawn',value:hover}]);note('Start point saved.');}
    else if(tool==='select'||tool==='demolish'){if(apply){selected=hit.id;stage.hover(null);stage.select(selected);renderTools();refresh();note(selected?'Object selected.':'No object selected.');}else stage.hover(hit.id);}
  }
  const eventCleanups:(()=>void)[]=[];
  function bind(v:CityStage){
    const c=v.canvas;let lastHover=0;let gesture:{id:number;button:number;x:number;y:number;travel:number}|undefined;
    const on=<K extends keyof HTMLElementEventMap>(type:K,handler:(e:HTMLElementEventMap[K])=>void,opts?:AddEventListenerOptions)=>{
      c.addEventListener(type,handler,opts);eventCleanups.push(()=>c.removeEventListener(type,handler,opts));
    };
    on('contextmenu',e=>e.preventDefault());
    on('pointerdown',e=>{if(gesture||e.button>2)return;c.focus();c.setPointerCapture(e.pointerId);gesture={id:e.pointerId,button:e.button,x:e.clientX,y:e.clientY,travel:0};e.preventDefault();});
    on('pointermove',e=>{
      if(gesture?.id===e.pointerId){
        const dx=e.clientX-gesture.x,dy=e.clientY-gesture.y;gesture.x=e.clientX;gesture.y=e.clientY;gesture.travel+=Math.hypot(dx,dy);
        if(gesture.button===2){v.orbit(dx,dy);v.showGhost(null,yaw,false);}
        else if(gesture.button===1||gesture.button===0&&tool==='select'&&gesture.travel>4){v.pan(dx,dy);v.showGhost(null,yaw,false);}
      }else if((tool==='place'||tool==='select'||tool==='demolish')&&performance.now()-lastHover>32){lastHover=performance.now();pickAt(e,false);}
    });
    on('pointerup',e=>{if(gesture?.id!==e.pointerId)return;const click=gesture.button===0&&gesture.travel<5;gesture=undefined;if(c.hasPointerCapture(e.pointerId))c.releasePointerCapture(e.pointerId);if(click)pickAt(e,true);});
    on('pointercancel',()=>{gesture=undefined;v.showGhost(null,yaw,false);});
    on('lostpointercapture',()=>{gesture=undefined;});
    on('pointerleave',()=>{if(!gesture){v.showGhost(null,yaw,false);v.hover(null);}});
    on('wheel',e=>{e.preventDefault();v.zoom(e.deltaY);v.showGhost(null,yaw,false);},{passive:false});
    on('keydown',e=>{
      const key=e.key.toLowerCase();
      if((e.ctrlKey||e.metaKey)&&key==='z'){e.preventDefault();restore(e.shiftKey?'redo':'undo');}
      else if((e.ctrlKey||e.metaKey)&&key==='y'){e.preventDefault();restore('redo');}
      else if(key==='escape'){e.preventDefault();e.stopPropagation();if(!resume.hidden)resume.click();else cancel();}
      else if(key==='r'&&tool==='place'){e.preventDefault();rotate();}
      else if(key==='delete'&&selected&&tool==='demolish'){e.preventDefault();remove();}
      else if(['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright'].includes(key)){
        e.preventDefault();v.pan(key==='a'||key==='arrowleft'?35:key==='d'||key==='arrowright'?-35:0,key==='w'||key==='arrowup'?35:key==='s'||key==='arrowdown'?-35:0);
      }
    });
  }
  function open(next:CityDocument){
    if(dead||busy)return Promise.resolve();busy=true;const token=++stageToken;
    opening=(async()=>{
    try{
      note('Opening real 3D city…');library.hidden=true;
      for(const remove of eventCleanups.splice(0))remove();
      await stage?.dispose();stage=undefined;
      if(dead||token!==stageToken)return;
      doc=next;savedRevision=queuedRevision=next.revision;saveFailed=false;history=createCityHistory();saveLabel.textContent='Saved · rev '+savedRevision;
      category=null;tool='select';selected=null;hover=null;
      const view=await createCityStage(stageHost,next,{assets:options.assets,forceWebGL:options.forceWebGL,quality:options.quality,onError:fail,onProgress:refresh});
      if(dead||token!==stageToken){await view.dispose();return;}
      stage=view;bind(view);renderTools();refresh();view.canvas.focus();note('City open. Select a tool or move the free camera.');
    }catch(error){library.hidden=false;fail(error);}finally{busy=false;}
    })();return opening;
  }
  footer.append(tools,status,stats);
  stageHost.append(info,hints,library,resume);
  root.append(top,stageHost,footer);host.append(root);renderTools();
  root.addEventListener('keydown',e=>{
    if(e.target===stage?.canvas)return;
    const editing=e.target instanceof HTMLInputElement||e.target instanceof HTMLSelectElement;
    if(e.key==='Escape'){e.preventDefault();e.stopPropagation();if(!resume.hidden)resume.click();else if(!library.hidden&&doc)library.hidden=true;else cancel();}
    else if(!editing&&(e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();restore(e.shiftKey?'redo':'undo');}
    else if(!editing&&e.key.toLowerCase()==='r'&&tool==='place'){e.preventDefault();rotate();}
  });
  void (async()=>{await list();if(options.initialId){const loaded=await repo.load(options.initialId);if(loaded){await open(loaded.doc);if(options.initialMessage)note(options.initialMessage,true);}}})().catch(fail);
  return {async dispose(){
    if(dead)return;dead=true;stageToken++;window.clearTimeout(saveTimer);
    for(const remove of eventCleanups.splice(0))remove();
    try{await queueSave();}finally{await opening;await stage?.dispose();root.remove();}
  }};
}
