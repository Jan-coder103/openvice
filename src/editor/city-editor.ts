import './city-editor.css';
import { CITY_BYTE_LIMIT, CITY_LIMITS, CITY_PRESETS, cityJSON, createCity, createCityHistory, migrateIslandDraft, mintId } from './city.ts';
import type { CityDocument, CityOp } from './city.ts';
import { browserCityRepository } from './city-store.ts';
import { createCityStage } from './city-stage.ts';
import type { CityStage } from './city-stage.ts';
import { legacyTestIsland, cityGround } from './city-view-data.ts';
import { readIslandJSON, clearGround, SURFACES } from './map.ts';
import { propContains } from './terrain.ts';
import type { IslandDraft } from './map.ts';
import type { AssetRegistry } from '../assets/index.ts';
import type { QualityTier } from '../quality/index.ts';
import type { Point } from '../world/island.ts';

import { createTerrainStroke } from './city-terrain-brush.ts';
import type { Brush, TerrainMode } from './city-terrain-brush.ts';
import { cityToolIcon } from './city-tool-icons.ts';
import type { CityToolIcon } from './city-tool-icons.ts';
import { ROAD_PROFILES, roadProfile, edgePath, curvedPath, simplifyPath, lengths, distance } from './city-road-profiles.ts';
import { DEFAULT_SNAPS, snapRoadPoint, gridRoadPaths, planRoads, planUpgrade, planRemoveRoad, suppressRoadFurniture } from './city-road-network.ts';
import type { RoadPlan, SnapOptions } from './city-road-network.ts';
import { sampleRoad } from './roads.ts';

type RoadTool='road-straight'|'road-curve'|'road-freehand'|'road-grid'|'road-upgrade'|'road-remove';
type Tool='select'|'spawn'|'place'|'demolish'|'sample'|TerrainMode|RoadTool;
const roadModes:Record<RoadTool,string>={'road-straight':'Straight','road-curve':'Curve','road-freehand':'Freehand','road-grid':'Grid','road-upgrade':'Upgrade','road-remove':'Remove road'};
const isRoad=(tool:Tool):tool is RoadTool=>Object.hasOwn(roadModes,tool);
const terrainLabels:Record<TerrainMode,string>={land:'Add land',water:'Remove land',raise:'Raise',lower:'Lower',smooth:'Smooth',level:'Level',slope:'Slope',paint:'Paint'};
const isBrush=(tool:Tool):tool is TerrainMode=>Object.hasOwn(terrainLabels,tool);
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
  const brush:Brush={mode:'land',radius:32,strength:.65,falloff:'soft',material:'sand',target:.25,slope:10,direction:0};
  let sampleReturn:TerrainMode='level',stroke:ReturnType<typeof createTerrainStroke>|undefined,strokeFrame=0;
  let opening:Promise<void>|undefined;
  let roadProfileId='local',roadAnchor:Point|null=null,curveControl:Point|null=null,roadSelection:string|null=null,freehand:Point[]|null=null,gridSpacing=36;
  const snaps:SnapOptions={...DEFAULT_SNAPS};
  let roadPreviewTimer=0,lastRoadPreview=0,pendingRoadPoint:Point|null=null;
  const isConstruct=()=>isRoad(tool)&&tool!=='road-upgrade'&&tool!=='road-remove';
  function abortRoad(){
    window.clearTimeout(roadPreviewTimer);roadPreviewTimer=0;pendingRoadPoint=null;
    roadAnchor=null;curveControl=null;freehand=null;roadSelection=null;
    stage?.showRoadPreview([],roadProfileId,true);root.dataset.roadPreview='';root.dataset.roadSelected='';
  }
  function roadPaths(point:Point){
    if(!roadAnchor)return [];
    if(tool==='road-grid')return gridRoadPaths(roadAnchor,point,gridSpacing);
    if(tool==='road-curve'&&curveControl)return [curvedPath(roadAnchor,curveControl,point)];
    if(tool==='road-freehand'&&freehand){
      const ps=[...freehand];if(distance(ps.at(-1)!,point)>.1)ps.push(point);
      const simplified=simplifyPath(ps,.8);
      return simplified.length<2?[]:[simplifyPath(sampleRoad({kind:'side',points:simplified}),.4)];
    }
    return [[roadAnchor,point]];
  }
  function roadPoint(raw:Point,anchor=roadAnchor){return snapRoadPoint(doc!,raw,anchor,snaps);}
  function previewRoad(raw:Point){
    if(!doc||!stage||!isConstruct())return;
    const snapped=roadPoint(raw),p=snapped.point;
    if(!roadAnchor){stage.showBrush(p,roadProfile(roadProfileId)!.laneWidth);note(snapped.guide+' · Choose road start.');return;}
    const paths=roadPaths(p);
    if(tool==='road-curve'&&!curveControl){
      stage.showRoadPreview(paths,roadProfileId,true);note('Choose the curve control point. Backspace resets it.');return;
    }
    const result=planRoads(doc,paths,roadProfileId,stage.terrainFootprint,true);
    stage.showRoadPreview(paths,roadProfileId,!result.error);root.dataset.roadPreview=result.error?'invalid':'valid';
    const metres=paths.reduce((sum,path)=>sum+(lengths(path).at(-1)??0),0),a=Math.atan2(p.z-roadAnchor.z,p.x-roadAnchor.x)*180/Math.PI;
    note(result.error??(snapped.guide+' · '+Math.round(metres)+' m · '+Math.round(a)+'° · Click/release to build'),!!result.error);
  }
  function queueRoadPreview(p:Point){
    pendingRoadPoint=p;if(roadPreviewTimer)return;
    const run=()=>{roadPreviewTimer=0;const point=pendingRoadPoint;pendingRoadPoint=null;lastRoadPreview=performance.now();if(point&&!dead&&isConstruct())previewRoad(point);};
    roadPreviewTimer=window.setTimeout(run,Math.max(0,90-(performance.now()-lastRoadPreview)));
  }
  function applyRoad(plan:RoadPlan,message:string){
    window.clearTimeout(roadPreviewTimer);roadPreviewTimer=0;pendingRoadPoint=null;
    if(!doc)return;
    if(plan.error){note(plan.error+' Nothing changed.',true);root.dataset.roadPreview='invalid';return;}
    if(!plan.ops.length){note('No road changed.');return;}
    doc.nextId=Math.max(doc.nextId,plan.nextId);commit(plan.ops,true);abortRoad();renderTools();note(message+' Undo restores the whole edit.');
  }
  function roadClick(raw:Point){
    if(!doc||!stage)return;
    if(!stage.terrainReady()){note('Terrain is updating. Wait for the preview.',true);return;}
    const point=roadPoint(raw).point;
    if(!roadAnchor){roadAnchor=point;note(tool==='road-curve'?'Click a control point to shape the curve.':'Choose the road endpoint.');return;}
    if(tool==='road-curve'&&!curveControl){curveControl=point;note('Move the endpoint to preview the curve, then click to build.');return;}
    const paths=roadPaths(point);applyRoad(planRoads(doc,paths,roadProfileId,stage.terrainFootprint),'Road network updated.');
  }
  function selectRoad(id:string|null){
    roadSelection=id;root.dataset.roadSelected=id??'';renderTools();
    const edge=doc?.roadEdges.find(e=>e.id===id);
    if(!edge){stage?.showRoadPreview([],roadProfileId,true);note('Select an existing road.');return;}
    if(tool==='road-remove'){stage?.showRoadPreview([edgePath(edge)],edge.profile,false);note('Selected '+roadProfile(edge.profile)?.label+'. Confirm removal.');}
    else previewUpgrade();
  }
  function previewUpgrade(){
    if(!doc||!stage||!roadSelection)return;const edge=doc.roadEdges.find(e=>e.id===roadSelection);if(!edge)return;
    const result=planUpgrade(doc,edge.id,roadProfileId,false,stage.terrainFootprint,true);
    stage.showRoadPreview([edgePath(edge)],roadProfileId,!result.error);root.dataset.roadPreview=result.error?'invalid':'valid';
    note(result.error??('Upgrade '+roadProfile(edge.profile)?.label+' → '+roadProfile(roadProfileId)?.label+'. Confirm to apply.'),!!result.error);
  }
  function upgrade(reverse:boolean){
    if(!doc||!stage||!roadSelection)return;const edge=doc.roadEdges.find(e=>e.id===roadSelection);if(!edge)return;
    applyRoad(planUpgrade(doc,edge.id,reverse?edge.profile:roadProfileId,reverse,stage.terrainFootprint),reverse?'Direction reversed.':'Road upgraded.');
  }
  function removeRoad(){
    if(doc&&roadSelection)applyRoad(planRemoveRoad(doc,roadSelection),'Road removed.');
  }

  function abortBrush(){
    stroke=undefined;if(strokeFrame){cancelAnimationFrame(strokeFrame);strokeFrame=0;}
    stage?.showStroke(null);stage?.showBrush(null,brush.radius);root.dataset.brush='';
  }
  function previewStroke(){
    if(!stroke||strokeFrame)return;
    strokeFrame=requestAnimationFrame(()=>{
      strokeFrame=0;if(!stroke)return;
      const p=stroke.preview();stage?.showStroke(p);
      root.dataset.brush=p.blocked?'blocked':'active';
      note(p.blocked??('Preview · '+p.changedCells+' cells · release to apply, Esc to cancel'),!!p.blocked);
    });
  }
  function endBrush(){
    const current=stroke;if(!current)return;
    const result=current.finish();abortBrush();
    if(result.blocked){note(result.blocked+' Nothing changed.',true);return;}
    if(!result.ops.length){note('No terrain changed.');return;}
    commit(result.ops,true);note('Terrain changed · '+result.changedCells+' cells. Undo restores the whole stroke.');
  }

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
        (s.skipped?' · '+s.skipped+' outside preview or unsupported':'')+(s.failed?' · '+s.failed+' unavailable':'')+(s.deferredRoads?' · '+s.deferredRoads+' road previews deferred':'')+(doc.roadEdges.length?' · '+s.lanes+' lanes · '+s.foot+' foot lanes · '+s.signals+' signals':'');
      root.dataset.compiled=String(s.compiled.compiled);root.dataset.retainedBytes=String(s.compiled.retainedBytes);
    }
    const selectedModel=doc.placements.find(p=>p.id===selected);
    root.dataset.selected=selected??'';root.dataset.revision=String(doc.revision);
    root.dataset.placements=String(doc.placements.length);root.dataset.roads=String(doc.roadEdges.length);root.dataset.roadNodes=String(doc.roadNodes.length);
    if(selectedModel)info.textContent+=' · Selected '+selectedModel.assetId;
  }
  function commit(ops:CityOp[],geometry=false){
    if(stroke)abortBrush();
    if(!doc||!ops.length)return;
    const affected=history.commit(doc,ops);stage?.updateDocument(doc,geometry,affected);autosave();refresh();
  }
  function restore(way:'undo'|'redo'){
    if(!doc)return;
    abortBrush();abortRoad();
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
  const overview=button('Overview',()=>{abortBrush();stage?.overview();stage?.canvas.focus();});
  const topView=button('Top down',()=>{abortBrush();stage?.top();stage?.canvas.focus();});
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
    abortBrush();abortRoad();tool='select';category=null;selected=null;hover=null;stage?.clearGhost();stage?.select(null);stage?.hover(null);renderTools();refresh();note('Selection cleared.');
  }
  function choose(next:Tool){
    abortBrush();abortRoad();tool=next;selected=null;stage?.select(null);stage?.hover(null);stage?.clearGhost();
    if(next==='place')void stage?.preview(model);
    renderTools();
    note(isRoad(next)?(next==='road-upgrade'||next==='road-remove'?'Select an existing road.':next==='road-freehand'?'Drag a road centreline, release to build.':'Choose a road start point.'):isBrush(next)?'Click or drag a terrain stroke. Release to apply; Esc cancels.':next==='sample'?'Click dry ground to sample the target height.':next==='place'?'Move over dry, clear ground. Click to place. R rotates, Esc cancels.':next==='spawn'?'Click dry ground to place the start point.':next==='demolish'?'Select an object, then confirm removal.':'Click an object to select; drag to pan.');
  }
  const categories:Category[]=['Terrain','Roads','Zones','Objects','Demolish'];
  function renderTools(){
    const active=!!stage;
    const controls:HTMLElement[]=[];
    const b=(label:string,fn:()=>void,pressed?:boolean,icon:CityToolIcon='select')=>{
      const element=button(label,fn);element.disabled=!active;
      element.replaceChildren(cityToolIcon(icon),el('span',label));element.classList.add('city-editor__tool');
      if(pressed!==undefined)element.setAttribute('aria-pressed',String(pressed));
      return element;
    };
    if(!category){
      controls.push(b('Select',()=>choose('select'),tool==='select'),...categories.map((cat,i)=>{
        const item=b(cat,()=>{category=cat;choose(cat==='Demolish'?'demolish':cat==='Roads'?'road-straight':'select');},false,(['terrain','roads','zones','objects','demolish'] as const)[i]!);
        item.dataset.category=cat;item.setAttribute('aria-label',cat);return item;
      }));
    }else{
      controls.push(b('← Tools',()=>{category=null;choose('select');},undefined,'back'),el('strong',category));
      if(category==='Terrain'){
        for(const [mode,label] of Object.entries(terrainLabels))controls.push(b(label,()=>choose(mode as TerrainMode),tool===mode,mode as TerrainMode));
        controls.push(b('Start point',()=>choose('spawn'),tool==='spawn','spawn'));
        if(isBrush(tool)||tool==='sample'){
          const settings=el('div');settings.className='city-editor__brush-settings';
          const range=(label:string,value:number,min:number,max:number,step:number,unit:string,update:(value:number)=>void)=>{
            const input=el('input');input.type='range';input.min=String(min);input.max=String(max);input.step=String(step);input.value=String(value);input.setAttribute('aria-label',label);
            const text=el('span',label+' '+value+unit),wrap=el('label');wrap.append(text,input);
            input.addEventListener('input',()=>{update(Number(input.value));text.textContent=label+' '+input.value+unit;});return wrap;
          };
          const number=(label:string,value:number,min:number,max:number,step:number,update:(value:number)=>void)=>{
            const input=el('input');input.type='number';input.min=String(min);input.max=String(max);input.step=String(step);input.value=String(value);input.setAttribute('aria-label',label);
            const wrap=el('label',label);wrap.append(input);
            input.addEventListener('change',()=>{const v=input.valueAsNumber;const n=Number.isFinite(v)?Math.max(min,Math.min(max,v)):value;input.value=String(n);update(n);});return wrap;
          };
          settings.append(range('Brush radius',brush.radius,4,96,4,' m',v=>{brush.radius=v;stage?.showBrush(null,v);}));
          const mode=tool==='sample'?sampleReturn:tool;
          if(mode==='land'||mode==='paint'){
            const select=el('select');select.setAttribute('aria-label','Terrain material');
            for(const material of SURFACES.slice(1)){const opt=el('option',material[0]!.toUpperCase()+material.slice(1));opt.value=material;select.append(opt);}
            select.value=brush.material;select.addEventListener('change',()=>{brush.material=select.value as Brush['material'];});const label=el('label','Material');label.append(select);settings.append(label);
          }
          if(mode!=='land'&&mode!=='water'&&mode!=='paint'){
            settings.append(range('Strength',Math.round(brush.strength*100),5,100,5,'%',v=>{brush.strength=v/100;}));
            const falloff=el('select');falloff.setAttribute('aria-label','Brush falloff');
            for(const type of ['soft','hard'] as const){const opt=el('option',type==='soft'?'Soft edge':'Hard edge');opt.value=type;falloff.append(opt);}
            falloff.value=brush.falloff;falloff.addEventListener('change',()=>{brush.falloff=falloff.value as Brush['falloff'];});settings.append(falloff);
          }
          if(mode==='level'||mode==='slope'){
            settings.append(number('Target height (m)',brush.target,-4,64,.1,v=>{brush.target=v;}),
              b('Sample height',()=>{sampleReturn=mode;choose('sample');},tool==='sample','sample'));
          }
          if(mode==='slope')settings.append(number('Grade (%)',brush.slope,-100,100,1,v=>{brush.slope=v;}),
            number('Direction (° east → south)',brush.direction,0,360,5,v=>{brush.direction=v;}));
          controls.push(settings);
        }
      }else if(category==='Roads'){
        const icons:CityToolIcon[]=['straight','curve','freehand','grid','upgrade','demolish'];
        for(const [i,[mode,label]] of Object.entries(roadModes).entries())controls.push(b(label,()=>choose(mode as RoadTool),tool===mode,icons[i]!));
        if(tool==='road-upgrade'||tool==='road-remove'){
          const apply=b(tool==='road-upgrade'?'Apply upgrade':'Confirm removal',()=>tool==='road-upgrade'?upgrade(false):removeRoad(),undefined,'confirm');apply.disabled=!roadSelection;controls.push(apply);
          if(tool==='road-upgrade'){const current=doc?.roadEdges.find(e=>e.id===roadSelection),p=current&&roadProfile(current.profile);const reverse=b('Reverse direction',()=>upgrade(true),undefined,'reverse');reverse.disabled=!p||p.backward>0||p.forward===0;controls.push(reverse);}
        }
        if(tool!=='road-remove'){
          const settings=el('div');settings.className='city-editor__road-options';
          const profiles=el('div');profiles.className='city-editor__road-profiles';profiles.setAttribute('aria-label','Road profiles');
          const profileIcons:CityToolIcon[]=['roads','oneway','oneway','avenue','avenue','gravel','path','bridge'];
          ROAD_PROFILES.forEach((p,i)=>{
            const item=b(p.label,()=>{roadProfileId=p.id;if(tool!=='road-upgrade')abortRoad();renderTools();if(tool==='road-upgrade')previewUpgrade();},roadProfileId===p.id,profileIcons[i]!);
            item.title=p.label+' · '+(p.forward+p.backward)+' lanes · '+p.speed+' km/h';profiles.append(item);
          });
          settings.append(profiles);
          if(isConstruct()){
            const toggle=el('div');toggle.className='city-editor__snap-options';
            toggle.append(el('strong','Snapping'));
            for(const [key,label] of [['grid','Grid'],['angle','Angle'],['length','Length'],['roads','Existing roads']] as const){
              const input=el('input');input.type='checkbox';input.checked=snaps[key];input.setAttribute('aria-label','Snap '+label.toLowerCase());
              input.addEventListener('change',()=>{snaps[key]=input.checked;});const wrap=el('label');wrap.append(input,document.createTextNode(label));toggle.append(wrap);
            }
            if(tool==='road-grid'){const label=el('label','Block spacing (m)'),input=el('input');input.type='number';input.min='20';input.max='80';input.step='4';input.value=String(gridSpacing);input.setAttribute('aria-label','Block spacing');input.addEventListener('change',()=>{gridSpacing=Math.max(20,Math.min(80,Number(input.value)||36));input.value=String(gridSpacing);});label.append(input);toggle.append(label);}
            settings.append(toggle);
          }
          controls.push(settings);
        }
      }else if(category==='Objects'){
        controls.push(b('Select object',()=>choose('select'),tool==='select'));
        const assetIcons:Record<string,CityToolIcon>={'legacy:house':'house','legacy:minivan':'minivan','legacy:pickup':'pickup',
          'procedural-village-chapel':'chapel','palm-tree-a307da':'palm','cobra-head-street-light-3e25b8':'lamp','street-sign-post-c621b4':'sign','traffic-light-5e5ae6':'signal'};
        for(const entry of stage?.assets??[])controls.push(b(entry.label,()=>{model=entry.id;choose('place');},tool==='place'&&model===entry.id,assetIcons[entry.id]??'objects'));
        if(tool==='place')controls.push(b('Rotate 15°',()=>rotate(),undefined,'rotate'));
      }else if(category==='Demolish'){
        controls.push(b('Pick object',()=>choose('demolish'),tool==='demolish'),b('Pick road',()=>choose('road-remove'),tool==='road-remove','roads'));
        const del=b('Remove selected',()=>tool==='road-remove'?removeRoad():remove(),undefined,'demolish');del.disabled=tool==='road-remove'?!roadSelection:!selected;controls.push(del);
      }else controls.push(el('span','Zoning and automatic growth arrive in F138.'));
    }
    const brushPanel=controls.findIndex(control=>control.classList.contains('city-editor__brush-settings')||control.classList.contains('city-editor__road-options'));
    if(brushPanel<0)controls.push(b('Cancel / Esc',cancel,undefined,'cancel'));else controls.splice(brushPanel,0,b('Cancel / Esc',cancel,undefined,'cancel'));
    tools.replaceChildren(...controls);
  }
  function rotate(){yaw=(yaw+Math.PI/12)%(Math.PI*2);if(hover&&stage)stage.showGhost(hover,yaw,stage.canPlace(model,hover,yaw));}
  function remove(){
    if(!doc||!selected)return;
    const p=doc.placements.find(p=>p.id===selected);
    if(p?.origin==='generated'&&p.role==='road-fixture'){commit(suppressRoadFurniture(doc,p));selected=null;stage?.select(null);renderTools();note('Road fixture removed and suppressed. Undo restores it.');return;}
    if(!p||p.parcelId||p.origin!=='manual'){note('Generated or parcel-bound objects are protected until zoning tools are available.',true);return;}
    commit([{kind:'placement',id:p.id,value:null}]);selected=null;stage?.select(null);renderTools();note('Object removed. Undo restores it.');
  }
  function pickAt(event:PointerEvent,apply:boolean){
    if(!stage||!doc||root.classList.contains('city-editor--preview'))return;
    if(isRoad(tool)){
      if(tool==='road-upgrade'||tool==='road-remove'){if(apply)selectRoad(stage.roadAt(event.clientX,event.clientY)?.id??null);return;}
      const p=stage.pickTerrain(event.clientX,event.clientY);if(p&&Math.abs(p.x)<doc.extent/2&&Math.abs(p.z)<doc.extent/2){if(apply)roadClick(p);else previewRoad(p);}return;
    }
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
    }else if(apply&&tool==='sample'&&hover){
      const ground=cityGround(doc,hover);
      if(ground.surface==='water'){note('Sample height on dry ground.',true);return;}
      brush.target=Math.round(ground.y*1000)/1000;choose(sampleReturn);note('Sampled '+brush.target+' m. Click or drag to apply.');
    }else if(apply&&tool==='spawn'&&hover){if(cityGround(doc,hover).surface==='water'){note('Start point requires dry land.',true);return;}commit([{kind:'spawn',value:hover}]);note('Start point saved.');}
    else if(tool==='select'||tool==='demolish'){if(apply){selected=hit.id;stage.hover(null);stage.select(selected);renderTools();refresh();note(selected?'Object selected.':'No object selected.');}else stage.hover(hit.id);}
  }
  const eventCleanups:(()=>void)[]=[];
  function bind(v:CityStage){
    const c=v.canvas;let lastHover=0;let gesture:{id:number;button:number;x:number;y:number;travel:number;brushing:boolean;roadDrag:boolean;roadStart:Point|null}|undefined;
    const on=<K extends keyof HTMLElementEventMap>(type:K,handler:(e:HTMLElementEventMap[K])=>void,opts?:AddEventListenerOptions)=>{
      c.addEventListener(type,handler,opts);eventCleanups.push(()=>c.removeEventListener(type,handler,opts));
    };
    on('contextmenu',e=>e.preventDefault());
    function brushPoint(e:PointerEvent){
      if(!doc)return null;const p=v.pickTerrain(e.clientX,e.clientY);
      return p&&Math.abs(p.x)<doc.extent/2&&Math.abs(p.z)<doc.extent/2?p:null;
    }
    function feedBrush(e:PointerEvent){
      if(!stroke)return;const p=brushPoint(e);v.showBrush(p,brush.radius,!!stroke.blocked());
      if(p){stroke.append(p);previewStroke();}
    }
    on('pointerdown',e=>{
      if(gesture||e.button>2)return;c.focus();c.setPointerCapture(e.pointerId);
      const brushing=e.button===0&&isBrush(tool)&&!root.classList.contains('city-editor--preview');
      const roadDrag=e.button===0&&isConstruct()&&tool!=='road-curve'&&!roadAnchor&&!root.classList.contains('city-editor--preview')&&v.terrainReady();
      const raw=roadDrag?brushPoint(e):null,roadStart=raw&&doc?roadPoint(raw,null).point:null;
      gesture={id:e.pointerId,button:e.button,x:e.clientX,y:e.clientY,travel:0,brushing,roadDrag:!!roadStart,roadStart};
      if(roadStart&&tool==='road-freehand'){roadAnchor=roadStart;freehand=[roadStart];}
      if(brushing&&doc&&isBrush(tool)){
        if(!v.terrainReady()){note('Terrain is updating. Wait for the preview.',true);}
        else {const p=brushPoint(e);if(p){stroke=createTerrainStroke(doc,{...brush,mode:tool},p,v.terrainFootprint);stroke.append(p);previewStroke();v.showBrush(p,brush.radius,!!stroke.blocked());}}
      }
      e.preventDefault();
    });
    on('pointermove',e=>{
      if(gesture?.id===e.pointerId){
        const dx=e.clientX-gesture.x,dy=e.clientY-gesture.y;gesture.x=e.clientX;gesture.y=e.clientY;gesture.travel+=Math.hypot(dx,dy);
        if(gesture.brushing){feedBrush(e);}
        else if(gesture.roadDrag&&gesture.travel>4){
          const p=brushPoint(e);if(p&&gesture.roadStart){
            roadAnchor=gesture.roadStart;
            if(freehand&&freehand.length<512&&distance(freehand.at(-1)!,p)>2.5)freehand.push(p);
            queueRoadPreview(p);
          }
        }
        else if(gesture.button===2){v.orbit(dx,dy);v.showGhost(null,yaw,false);v.showBrush(null,brush.radius);}
        else if(gesture.button===1||gesture.button===0&&tool==='select'&&gesture.travel>4){v.pan(dx,dy);v.showGhost(null,yaw,false);v.showBrush(null,brush.radius);}
      }else if(isBrush(tool)&&performance.now()-lastHover>32){lastHover=performance.now();const p=brushPoint(e);v.showBrush(p,brush.radius);}
      else if(isConstruct()){const p=brushPoint(e);if(p)queueRoadPreview(p);}
      else if((tool==='place'||tool==='select'||tool==='demolish')&&performance.now()-lastHover>32){lastHover=performance.now();pickAt(e,false);}
    });
    on('pointerup',e=>{
      if(gesture?.id!==e.pointerId)return;
      const current=gesture;gesture=undefined;
      if(current.brushing){feedBrush(e);endBrush();}
      else if(current.roadDrag&&current.travel>=5&&doc&&isConstruct()){
        const p=brushPoint(e);if(p&&current.roadStart){roadAnchor=current.roadStart;const paths=roadPaths(roadPoint(p).point);applyRoad(planRoads(doc,paths,roadProfileId,v.terrainFootprint),'Road network updated.');}
        if(tool==='road-freehand'&&freehand){freehand=null;roadAnchor=null;}
      }else if(current.roadDrag&&tool==='road-freehand'){abortRoad();note('Drag to draw a freehand road.');}
      else if(current.button===0&&current.travel<5)pickAt(e,true);
      if(c.hasPointerCapture(e.pointerId))c.releasePointerCapture(e.pointerId);
    });
    on('pointercancel',()=>{gesture=undefined;abortBrush();abortRoad();v.showGhost(null,yaw,false);});
    on('lostpointercapture',()=>{if(gesture?.brushing)abortBrush();if(gesture?.roadDrag)abortRoad();gesture=undefined;});
    on('pointerleave',()=>{if(!gesture){v.showGhost(null,yaw,false);v.hover(null);v.showBrush(null,brush.radius);if(isConstruct()){window.clearTimeout(roadPreviewTimer);roadPreviewTimer=0;pendingRoadPoint=null;}}});
    on('wheel',e=>{e.preventDefault();if(stroke)return;v.zoom(e.deltaY);v.showGhost(null,yaw,false);v.showBrush(null,brush.radius);},{passive:false});
    on('keydown',e=>{
      const key=e.key.toLowerCase();
      if((e.ctrlKey||e.metaKey)&&key==='z'){e.preventDefault();restore(e.shiftKey?'redo':'undo');}
      else if((e.ctrlKey||e.metaKey)&&key==='y'){e.preventDefault();restore('redo');}
      else if(key==='escape'){e.preventDefault();e.stopPropagation();if(!resume.hidden)resume.click();else cancel();}
      else if(key==='backspace'&&isConstruct()){e.preventDefault();if(curveControl){curveControl=null;note('Choose a new curve control point.');}else abortRoad();}
      else if(key==='r'&&tool==='place'){e.preventDefault();rotate();}
      else if(key==='delete'&&selected&&tool==='demolish'){e.preventDefault();remove();}
      else if(['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright'].includes(key)){
        e.preventDefault();if(stroke)return;v.showBrush(null,brush.radius);v.pan(key==='a'||key==='arrowleft'?35:key==='d'||key==='arrowright'?-35:0,key==='w'||key==='arrowup'?35:key==='s'||key==='arrowdown'?-35:0);
      }
    });
  }
  function open(next:CityDocument){
    if(dead||busy)return Promise.resolve();abortBrush();abortRoad();busy=true;const token=++stageToken;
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
    if(dead)return;abortBrush();abortRoad();dead=true;stageToken++;window.clearTimeout(saveTimer);
    for(const remove of eventCleanups.splice(0))remove();
    try{await queueSave();}finally{await opening;await stage?.dispose();root.remove();}
  }};
}
