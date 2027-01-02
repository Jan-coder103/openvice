import { POI_NAMES, isPoiRole } from '../gameplay/poi-roles.ts';
import { poiRolesFor, createCityPoiIndex, isPoiStockCompatible } from './city-pois.ts';
import { cityWorldSource } from './city-world-source.ts';
import { createCityStandingValidator } from './city-traffic.ts';
import './city-editor.css';
import { CITY_BYTE_LIMIT, CITY_PRESETS, cityJSON, createCity, createCityHistory, migrateIslandDraft, newCityId } from './city.ts';
import type { CityDocument, CityOp, Placement } from './city.ts';
import { browserCityRepository, isCityConflict } from './city-store.ts';
import { createCityStage } from './city-stage.ts';
import type { CityStage } from './city-stage.ts';
import { cityGround } from './city-view-data.ts';
import { createCityCompiler } from './city-compiler.ts';
import { readIslandJSON, SURFACES } from './map.ts';
import type { IslandDraft } from './map.ts';
import type { AssetRegistry } from '../assets/index.ts';
import type { QualityTier } from '../quality/index.ts';
import type { Point } from '../world/island.ts';

import { createTerrainStroke } from './city-terrain-brush.ts';
import type { Brush, TerrainMode } from './city-terrain-brush.ts';
import { cityToolIcon } from './city-tool-icons.ts';
import type { CityToolIcon } from './city-tool-icons.ts';
import { ROAD_PROFILES, roadProfile, edgePath, curvedPath, simplifyPath, lengths, distance } from './city-road-profiles.ts';
import { DEFAULT_SNAPS, snapRoadPoint, gridRoadPaths, planRemoveRoad, roadHandles, roundaboutPaths, planRoundabout, roundaboutComponent } from './city-road-network.ts';
import type { RoadPlan, RoadHandle, SnapOptions } from './city-road-network.ts';
import { editRoadHandle, editRoadUpgrade, editRoadConstruction } from './city-road-edit.ts';
import type { RoadEditPlan } from './city-road-edit.ts';
import { sampleRoad } from './roads.ts';
import { objectCategories, objectEntry, objectSourceScale, planAreaObjects, planDeleteObject, planDuplicateObject,
  planLineObjects, planMoveObject, planPlaceObject, planRotateObject, planScaleObject,
  scaleVariants, snapObjectPoint, snapObjectYaw } from './city-objects.ts';
import type { ObjectPlan } from './city-objects.ts';
import { ASSET_PREFERENCES_KEY, ASSET_PAGE_SIZE, assetPage, browserAssets, emptyAssetPreferences, favoriteAsset,
  readAssetPreferences, sampleAsset, useAsset } from './city-asset-browser.ts';
import type { AssetView } from './city-asset-browser.ts';
import { assetThumbnail } from './city-asset-thumbnail.ts';
import { cameraMotion, OBJECT_TAP_RADIANS, objectRotationDelta } from './city-motion.ts';
import { validateCitySpawn } from './city-traffic.ts';
import { createEditorCatalog } from '../assets/catalog.ts';
import type { EditorCatalog } from '../assets/catalog.ts';
import { ZONING_KINDS, ZONE_COLORS, planZoning, previewZoning, planParcelOwnership, zoneAt, zoningAssets } from './city-zoning.ts';
import type { BuildingZone, ZoneMode, ZoneSelection, ZonePlan, ZonePreview } from './city-zoning.ts';

type RoadTool='road-straight'|'road-curve'|'road-freehand'|'road-grid'|'road-upgrade'|'road-remove'|'road-reshape'|'road-roundabout';
type Tool='select'|'spawn'|'place'|'line'|'area'|'move'|'demolish'|'sample'|'eyedropper'|TerrainMode|RoadTool|ZoneMode|'zone-select';
const roadModes:Record<RoadTool,string>={'road-straight':'Straight','road-curve':'Curve','road-freehand':'Freehand','road-grid':'Grid','road-upgrade':'Upgrade','road-remove':'Remove road','road-reshape':'Reshape','road-roundabout':'Roundabout'};
const zoneModes:Record<ZoneMode,string>={'zone-brush':'Zone brush','zone-marquee':'Marquee','zone-fill':'Fill frontage','zone-erase':'Erase zone'};
const isZone=(tool:Tool):tool is ZoneMode=>Object.hasOwn(zoneModes,tool);
const isRoad=(tool:Tool):tool is RoadTool=>Object.hasOwn(roadModes,tool);
const terrainLabels:Record<TerrainMode,string>={land:'Add land',water:'Remove land',raise:'Raise',lower:'Lower',smooth:'Smooth',level:'Level',slope:'Slope',paint:'Paint'};
const isBrush=(tool:Tool):tool is TerrainMode=>Object.hasOwn(terrainLabels,tool);
type Category='Terrain'|'Roads'|'Zones'|'Objects'|'Demolish';
type Options={assets:AssetRegistry;forceWebGL:boolean;quality:QualityTier;legacyDraft():IslandDraft|null;
  inspect?:boolean;touch?:boolean;exit():void};

/** F134 city-building shell. New tool families extend this controller in F135–F138. */
export function openCityEditor(host:HTMLElement,options:Options){
  let summaryCatalog:EditorCatalog|undefined;
  const repo=browserCityRepository(doc=>validateCitySpawn(doc,summaryCatalog??=createEditorCatalog(options.assets)));
  const el=<K extends keyof HTMLElementTagNameMap>(tag:K,text?:string)=>{
    const node=document.createElement(tag);if(text!==undefined)node.textContent=text;return node;
  };
  const root=el('section');root.className='city-editor';root.setAttribute('aria-label','OpenVice 3D city editor');
  const top=el('header');top.className='city-editor__top';
  const brand=el('strong','OPENVICE');const title=el('span','CITY BUILDER / 3D');title.className='city-editor__brand';
  const name=el('input');name.setAttribute('aria-label','City name');name.maxLength=64;name.disabled=true;
  const stageHost=el('div');stageHost.className='city-editor__stage';
  const selectionInspector=el('aside');selectionInspector.className='city-editor__selection-inspector';selectionInspector.hidden=true;selectionInspector.setAttribute('aria-label','Selected object tools');
  const fps=el('span','FPS: idle');fps.className='city-editor__fps';fps.setAttribute('aria-label','Editor FPS');fps.title='Actual render cadence; idle means no new frames.';
  const collisionToggle=el('input');collisionToggle.type='checkbox';collisionToggle.setAttribute('aria-label','Collision boxes');collisionToggle.disabled=true;
  const collisionLabel=el('label');collisionLabel.className='city-editor__collision-toggle';collisionLabel.append(collisionToggle,document.createTextNode('Collision boxes'));
  collisionToggle.addEventListener('change',()=>{stage?.setCollisionBoxes(collisionToggle.checked);stage?.canvas.focus({preventScroll:true});});
  const library=el('section');library.className='city-editor__library';library.setAttribute('aria-label','Open cities');
  const footer=el('footer');footer.className='city-editor__bottom';
  const tools=el('nav');tools.className='city-editor__tools';tools.setAttribute('aria-label','City tools');
  const status=el('output');status.className='city-editor__status';status.setAttribute('role','status');
  const stats=el('small');stats.className='city-editor__stats';
  const hints=el('div','WASD / middle drag · Pan     Right drag · Orbit & pitch     Wheel · Zoom     Q/E · Rotate props     M · Move selected');hints.className='city-editor__hints';
  const info=el('div','Choose or create a city');info.className='city-editor__info';
  const resume=el('button','Return to editor');resume.type='button';resume.className='city-editor__return';resume.hidden=true;
  let doc:CityDocument|undefined,stage:CityStage|undefined,history=createCityHistory(),dead=false,busy=false;
  let tool:Tool='select',category:Category|null=null,model='legacy:house',yaw=0,selected:string|null=null,hover:Point|null=null;
  let objectQuery='',objectCategory='',objectRole='',placeRole='static',objectScale=1;
  let assetView:AssetView='all',assetPageIndex=0,assetPrefs=emptyAssetPreferences(),assetPrefsReady=false;
  function loadAssetPrefs(){
    if(!stage||assetPrefsReady)return;
    try{assetPrefs=readAssetPreferences(localStorage.getItem(ASSET_PREFERENCES_KEY),stage.catalog);}catch{}
    assetPrefsReady=true;
  }
  function saveAssetPrefs(){
    try{localStorage.setItem(ASSET_PREFERENCES_KEY,JSON.stringify(assetPrefs));}catch{note('Asset preferences could not be saved.',true);}
  }
  function recordAsset(id:string){loadAssetPrefs();assetPrefs=useAsset(assetPrefs,id);saveAssetPrefs();}
  let snapGrid=true,snapAngle=false,lineAnchor:Point|null=null,areaRadius=24;
  let stopMotion=()=>{},startRotation:(key:string)=>void=()=>{};
  let saveTimer=0,saveQueue=Promise.resolve(),savedRevision=0,queuedRevision=0,saveFailed=false,stageToken=0;
  // Save safety: CAS conflict stops autosave until reopen/copy;
  // recoveredPrimaryRevision routes the first save through repair.
  let saveConflict=false,recoveredPrimaryRevision:number|null=null;
  const brush:Brush={mode:'land',radius:32,strength:.65,falloff:'soft',material:'sand',target:.25,slope:10,direction:0};
  let sampleReturn:TerrainMode='level',stroke:ReturnType<typeof createTerrainStroke>|undefined,strokeFrame=0;
  let opening:Promise<void>|undefined;
  let roadProfileId='local',roadAnchor:Point|null=null,curveControl:Point|null=null,roadSelection:string|null=null,freehand:Point[]|null=null,gridSpacing=36;
  let upgradePreview:RoadEditPlan|null=null;
  let roundaboutRadius=24,roadPending:{plan:RoadEditPlan;revision:number;message:string}|null=null;
  const snaps:SnapOptions={...DEFAULT_SNAPS};
  let roadPreviewTimer=0,lastRoadPreview=0,pendingRoadPoint:Point|null=null;
  let zoneKind:BuildingZone='residential',zoneDensity:1|2|3=1,zoneRadius=12,zoneOverlay=false,zoneSelected:string|null=null;
  let queuedZonePreview:ZoneSelection|null=null;
  let zoneStroke:ZoneSelection|null=null,zonePending:{plan:ZonePlan;revision:number}|null=null,zonePreviewTimer=0,zoneDraft:ZonePreview[]=[];
  function renderZoneOverlay(){stage?.showZoning(!root.classList.contains('city-editor--preview')&&(category==='Zones'||zoneOverlay),zoneDraft,zoneSelected);}
  function abortZone(){
    window.clearTimeout(zonePreviewTimer);zonePreviewTimer=0;queuedZonePreview=null;zoneStroke=null;zonePending=null;zoneDraft=[];zoneSelected=null;root.dataset.zonePending='false';
    renderZoneOverlay();
  }
  function queueZonePreview(selection:ZoneSelection){
    if(zonePending)return;
    queuedZonePreview=selection;if(zonePreviewTimer)return;
    zonePreviewTimer=window.setTimeout(()=>{zonePreviewTimer=0;const next=queuedZonePreview;queuedZonePreview=null;if(doc&&!dead&&next){zoneDraft=previewZoning(doc,next);renderZoneOverlay();root.dataset.zonePreview=String(zoneDraft.length);}},85);
  }
  function zoneSelection(mode:ZoneMode,points:Point[]):ZoneSelection{return {mode,points,radius:zoneRadius,kind:zoneKind,density:zoneDensity};}
  function applyZone(plan:ZonePlan){
    if(!doc||!stage)return;
    zonePending=null;root.dataset.zonePending='false';zoneDraft=[];
    if(plan.error){renderZoneOverlay();note(plan.error+' Nothing changed.',true);renderTools();return;}
    if(!plan.ops.length){
      renderZoneOverlay();renderTools();note(plan.locked?'Pinned or manual parcels are protected.':plan.reasons[0]??'No eligible frontage selected.',true);return;
    }
    doc.nextId=Math.max(doc.nextId,plan.nextId);stage.animateGrowth(plan.growthIds);commit(plan.ops,true);
    renderTools();renderZoneOverlay();refresh();
    note(plan.built+' built · '+plan.vacant+' vacant · '+plan.removed+' removed'+(plan.fallback?' · '+plan.fallback+' lower-density fallback':'')+(plan.locked?' · '+plan.locked+' protected':'')+(plan.reasons.length?' · '+plan.reasons[0]:'')+' · Undo restores the whole edit.',plan.vacant>0);
  }
  function finishZone(selection:ZoneSelection){
    if(!doc||!stage)return;
    window.clearTimeout(zonePreviewTimer);zonePreviewTimer=0;queuedZonePreview=null;zoneStroke=null;stage.showBrush(null,zoneRadius);
    const plan=planZoning(doc,stage.catalog,selection);
    if(!plan.error&&plan.removed){
      zonePending={plan,revision:doc.revision};zoneDraft=plan.preview.map(p=>({...p,color:'#ff8b79'}));root.dataset.zonePending='true';renderZoneOverlay();renderTools();
      note('This edit removes '+plan.removed+' generated building(s). Confirm or cancel; pinned/manual buildings stay.',true);
    }else applyZone(plan);
  }
  function selectZone(p:Point){
    if(!doc||!stage)return;
    const parcel=zoneAt(doc,p);zoneSelected=parcel?.id??null;stage.select(parcel?.placementId??null);zoneDraft=[];renderTools();renderZoneOverlay();
    const z=doc.zones.find(z=>z.id===parcel?.zoneId);
    const building=doc.placements.find(p=>p.id===parcel?.placementId),actual=building&&stage.catalog.get(building.assetId)?.zoning?.density;
    note(parcel&&z?z.kind+' · requested density '+z.density+(actual?' · built '+actual:'')+(parcel.pinned?' · pinned':'')+(parcel.vacancy?' · '+parcel.vacancy:' · '+(parcel.placementId?'built':'vacant')):'Select a zoned parcel.');
  }
  function ownZone(action:'pin'|'manual'){
    if(!doc||!zoneSelected)return;
    const ops=planParcelOwnership(doc,zoneSelected,action);if(!ops.length)return;
    commit(ops,true);if(action==='manual'){zoneSelected=null;stage?.select(null);}
    renderTools();renderZoneOverlay();note(action==='manual'?'Building converted to an independent manual object; lot-owned dressing removed.':'Parcel pin updated.');
  }
  const isConstruct=()=>isRoad(tool)&&tool!=='road-upgrade'&&tool!=='road-remove'&&tool!=='road-reshape'&&tool!=='road-roundabout';
  function abortRoad(){
    window.clearTimeout(roadPreviewTimer);roadPreviewTimer=0;pendingRoadPoint=null;
    roadAnchor=null;curveControl=null;freehand=null;roadSelection=null;roadPending=null;upgradePreview=null;root.dataset.roadPending='false';stage?.showRoadHandles([]);zoneDraft=[];renderZoneOverlay();
    stage?.showRoadPreview([],roadProfileId,true);root.dataset.roadPreview='';root.dataset.roadSelected='';
  }
  function roadReviewText(plan:RoadEditPlan){
    return [plan.relocated.length+' relocated parcel(s)',plan.removed.length+' removed building(s)',plan.vacant.length+' vacant lot(s)',plan.changedBuildings.length+' updated building(s)',plan.remapped.length+' remapped access'].join(' · ');
  }
  function previewEdit(plan:RoadEditPlan,ids:Set<string>){
    if(!stage||!doc)return;
    const changed=plan.edges.filter(e=>ids.has(e.id)),nodes=new Set(changed.flatMap(e=>[e.from,e.to]));
    const edges=plan.edges.filter(e=>ids.has(e.id)||nodes.has(e.from)||nodes.has(e.to));
    if(edges.length)stage.showRoadNetworkPreview(edges,!plan.error);
    else stage.showRoadPreview([],roadProfileId,!plan.error);
    zoneDraft=plan.preview;renderZoneOverlay();root.dataset.roadPreview=plan.error?'invalid':'valid';
    note(plan.error??('Preview · '+roadReviewText(plan)+' · Confirm or cancel.'),!!plan.error);
  }
  function reviewRoad(plan:RoadEditPlan,message:string,ids:Set<string>){
    if(!doc||!stage)return;
    previewEdit(plan,ids);
    roadPending=(!plan.error&&plan.ops.length)?{plan,revision:doc.revision,message}:null;
    root.dataset.roadPending=String(!!roadPending);renderTools();stage.canvas.focus({preventScroll:true});
  }
  function confirmRoad(){
    if(!doc||!roadPending)return;
    if(doc.revision!==roadPending.revision){abortRoad();renderTools();note('City changed; preview the road edit again.',true);return;}
    const {plan,message}=roadPending;applyRoad(plan,message+' '+roadReviewText(plan)+'.');
  }
  function cancelRoadEdit(){
    roadPending=null;root.dataset.roadPending='false';zoneDraft=[];renderZoneOverlay();
    const id=roadSelection;if(id&&tool==='road-reshape')selectRoad(id);else {abortRoad();renderTools();note('Road edit canceled.');}
    stage?.canvas.focus({preventScroll:true});
  }
  function handleTarget(handle:RoadHandle,p:Point){
    if(!doc)return p;
    // Do not snap to the edge being reshaped or its own moving junction.
    const moving=new Set(handle.nodeId?doc.roadEdges.filter(e=>e.from===handle.nodeId||e.to===handle.nodeId).map(e=>e.id):[handle.edgeId]);
    const edge=doc.roadEdges.find(e=>e.id===handle.edgeId),path=edge&&edgePath(edge);
    const anchor=path?(handle.index===0?path.at(-1)!:path[0]!):null;
    return snapRoadPoint({...doc,roadEdges:doc.roadEdges.filter(e=>!moving.has(e.id)),roadNodes:doc.roadNodes.filter(n=>n.id!==handle.nodeId)},p,anchor,snaps).point;
  }
  function editHandle(handle:RoadHandle,p:Point,finished:boolean){
    if(!doc||!stage||tool!=='road-reshape')return;
    const target=handleTarget(handle,p),plan=editRoadHandle(doc,stage.catalog,handle,target,stage.terrainFootprint,!finished);
    const ids=new Set(handle.nodeId?doc.roadEdges.filter(e=>e.from===handle.nodeId||e.to===handle.nodeId).map(e=>e.id):[handle.edgeId]);
    stage.showBrush(target,1,!!plan.error);
    if(finished){reviewRoad(plan,'Road realigned.',ids);stage.showBrush(null,1);if(plan.error)stage.showRoadHandles(roadHandles(doc,handle.edgeId));}
    else previewEdit(plan,ids);
    if(!plan.error&&plan.edges.length){
      const ns=new Map(doc.roadNodes.map(n=>[n.id,n]));
      for(const edge of plan.edges.filter(e=>ids.has(e.id))){ns.set(edge.from,{id:edge.from,point:edgePath(edge)[0]!,grade:0});ns.set(edge.to,{id:edge.to,point:edgePath(edge).at(-1)!,grade:0});}
      stage.showRoadHandles(roadHandles({...doc,roadNodes:[...ns.values()],roadEdges:plan.edges},handle.edgeId));
    }
  }
  function roundabout(raw:Point,finish:boolean){
    if(!doc||!stage||roadPending||!stage.terrainReady())return;
    const center=snapRoadPoint(doc,raw,null,{...snaps,roads:false}).point,paths=roundaboutPaths(center,roundaboutRadius);
    const plan=planRoundabout(doc,center,roundaboutRadius,stage.terrainFootprint,!finish);
    const result={...plan,preview:[],relocated:[],removed:[],vacant:[],changedBuildings:[],remapped:[]};
    if(finish&&!plan.error){const ids=new Set(plan.edges.filter(e=>!doc!.roadEdges.some(old=>old.id===e.id)).map(e=>e.id));reviewRoad(result,'Roundabout built.',ids);}
    else {stage.showRoadPreview(paths,'roundabout',!plan.error);root.dataset.roadPreview=plan.error?'invalid':'valid';note(plan.error??('Roundabout · radius '+roundaboutRadius+' m · Click to review.'),!!plan.error);}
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
    if(tool==='road-roundabout'){roundabout(raw,false);return;}
    if(!doc||!stage||!isConstruct()||roadPending)return;
    const snapped=roadPoint(raw),p=snapped.point;
    if(!roadAnchor){stage.showBrush(p,roadProfile(roadProfileId)!.laneWidth);note(snapped.guide+' · Choose road start.');return;}
    const paths=roadPaths(p);
    if(tool==='road-curve'&&!curveControl){
      stage.showRoadPreview(paths,roadProfileId,true);note('Choose the curve control point. Backspace resets it.');return;
    }
    const result=editRoadConstruction(doc,stage.catalog,paths,roadProfileId,stage.terrainFootprint,true);if(zoneDraft.length||result.preview.length){zoneDraft=result.preview;renderZoneOverlay();}
    stage.showRoadPreview(paths,roadProfileId,!result.error);root.dataset.roadPreview=result.error?'invalid':'valid';
    const metres=paths.reduce((sum,path)=>sum+(lengths(path).at(-1)??0),0),a=Math.atan2(p.z-roadAnchor.z,p.x-roadAnchor.x)*180/Math.PI;
    note(result.error??(snapped.guide+' · '+Math.round(metres)+' m · '+Math.round(a)+'° · Click/release to build'),!!result.error);
  }
  function queueRoadPreview(p:Point){
    pendingRoadPoint=p;if(roadPreviewTimer)return;
    const run=()=>{roadPreviewTimer=0;const point=pendingRoadPoint;pendingRoadPoint=null;lastRoadPreview=performance.now();if(point&&!dead&&(isConstruct()||tool==='road-roundabout'))previewRoad(point);};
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
    constructRoad(roadPaths(point));
  }
  function constructRoad(paths:Point[][]){
    if(!doc||!stage)return;
    const plan=editRoadConstruction(doc,stage.catalog,paths,roadProfileId,stage.terrainFootprint);
    if(!plan.error&&plan.preview.length){
      const ids=new Set(plan.ops.flatMap(op=>op.kind==='roadEdge'&&op.value?[op.id]:[]));
      reviewRoad(plan,'Road network updated.',ids);
    }else applyRoad(plan,'Road network updated.');
  }
  function selectRoad(id:string|null){
    roadPending=null;upgradePreview=null;root.dataset.roadPending='false';zoneDraft=[];renderZoneOverlay();roadSelection=id;root.dataset.roadSelected=id??'';stage?.showRoadHandles([]);renderTools();
    const edge=doc?.roadEdges.find(e=>e.id===id);
    if(!edge){stage?.showRoadPreview([],roadProfileId,true);note('Select an existing road.');return;}
    if(tool==='road-remove'){if(edge.profile==='roundabout'){const ring=roundaboutComponent(doc!,edge.id);stage?.showRoadNetworkPreview(doc!.roadEdges.filter(e=>ring.has(e.id)),false);note('Selected whole roundabout ('+ring.size+' arcs). Confirm removal; approaches remain.');}else {stage?.showRoadPreview([edgePath(edge)],edge.profile,false);note('Selected '+roadProfile(edge.profile)?.label+'. Confirm removal.');}}
    else if(tool==='road-reshape'){stage?.showRoadPreview([edgePath(edge)],edge.profile,true);const handles=roadHandles(doc!,edge.id);stage?.showRoadHandles(handles);note(handles.length?'Drag a turquoise bend or gold junction handle; confirm the preview.':'This roundabout is fixed; reshape its approaches.');}
    else previewUpgrade();
  }
  function previewUpgrade(){
    if(!doc||!stage||!roadSelection)return;const edge=doc.roadEdges.find(e=>e.id===roadSelection);if(!edge)return;
    const result=editRoadUpgrade(doc,stage.catalog,edge.id,roadProfileId,false,stage.terrainFootprint);upgradePreview=result;renderTools();
    stage.showRoadPreview([edgePath(edge)],roadProfileId,!result.error);root.dataset.roadPreview=result.error?'invalid':'valid';
    zoneDraft=result.preview;renderZoneOverlay();note(result.error??('Upgrade '+roadProfile(edge.profile)?.label+' → '+roadProfile(roadProfileId)?.label+' · '+roadReviewText(result)+'. Apply upgrade to confirm.'),!!result.error);
  }
  function upgrade(reverse:boolean){
    if(!doc||!stage||!roadSelection)return;const edge=doc.roadEdges.find(e=>e.id===roadSelection);if(!edge)return;
    const result=editRoadUpgrade(doc,stage.catalog,edge.id,reverse?edge.profile:roadProfileId,reverse,stage.terrainFootprint);
    applyRoad(result,(reverse?'Direction reversed.':'Road upgraded.')+' '+roadReviewText(result)+'.');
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

  const note=(message:string,bad=false)=>{if(!dead){const state=bad?'error':'ready';if(status.textContent!==message)status.textContent=message;if(status.dataset.state!==state)status.dataset.state=state;}};
  const fail=(error:unknown)=>note(error instanceof Error?error.message:String(error),true);
  const button=(label:string,action:()=>void|Promise<void>)=>{
    const b=el('button',label);b.type='button';b.addEventListener('click',()=>{try{void Promise.resolve(action()).catch(fail);}catch(error){fail(error);}});return b;
  };
  const saveLabel=el('small','No city');saveLabel.className='city-editor__save-label';
  function queueSave(){
    window.clearTimeout(saveTimer);
    if(!doc)return saveQueue;
    // Conflicted: autosave/explicit save write nothing until the city
    // is reopened or saved as a copy. Resolve so leave/open can proceed.
    if(saveConflict)return Promise.resolve();
    const repairRevision=recoveredPrimaryRevision;
    if(repairRevision===null&&doc.revision===queuedRevision&&!saveFailed)return saveQueue;
    const snapshot=structuredClone(doc),expectedAtQueue=queuedRevision;
    queuedRevision=snapshot.revision;saveFailed=false;
    if(repairRevision!==null)recoveredPrimaryRevision=null;
    saveQueue=saveQueue.catch(()=>{}).then(async()=>{
      try{
        const saved=repairRevision!==null
          ?await repo.saveRecovered(snapshot,repairRevision)
          :await repo.save(snapshot,doc?.id===snapshot.id?savedRevision:expectedAtQueue);
        if(doc?.id===snapshot.id){
          savedRevision=saved.revision;saveFailed=false;
          if(repairRevision!==null){
            if(doc.revision===snapshot.revision){
              doc.revision=saved.revision;queuedRevision=saved.revision;
            }else{
              // Edited while repairing: stay ahead of the repair
              // revision and save the newer state on top of it.
              doc.revision=Math.max(doc.revision,saved.revision+1);
              void queueSave();
            }
          }
          saveLabel.textContent=savedRevision===doc.revision
            ?'Saved · rev '+savedRevision:'Saving…';
        }
      }catch(error){
        if(isCityConflict(error)&&doc?.id===snapshot.id){
          saveConflict=true;window.clearTimeout(saveTimer);
          saveLabel.textContent='Changed in another tab — reopen';
          saveAsCopy.hidden=false;
          note('This city was changed in another tab. Autosave stopped — reopen it, or use Save as copy to keep this version.',true);
          return;
        }
        if(doc?.id===snapshot.id&&queuedRevision===snapshot.revision)queuedRevision=savedRevision;
        if(repairRevision!==null&&doc?.id===snapshot.id&&recoveredPrimaryRevision===null)
          recoveredPrimaryRevision=repairRevision;
        saveFailed=true;saveLabel.textContent='Save failed';fail(error);throw error;
      }
    });
    // Report here, but retain the rejection for explicit save/open/leave.
    void saveQueue.catch(()=>{});
    return saveQueue;
  }
  function autosave(){
    if(saveConflict){saveLabel.textContent='Changed in another tab — reopen';return;}
    saveLabel.textContent=recoveredPrimaryRevision!==null
      ?'Recovered from backup — Save to repair':'Unsaved changes';
    window.clearTimeout(saveTimer);
    saveTimer=window.setTimeout(()=>{void queueSave().catch(()=>{});},400);
  }
  let validatedDoc:CityDocument|undefined,validatedRevision=-1,validatedSpawn:ReturnType<typeof validateCitySpawn>|null=null;
  function refresh(){
    if(!doc)return;
    name.value=doc.name;name.disabled=false;
    undo.disabled=!history.canUndo();redo.disabled=!history.canRedo();
    save.disabled=backup.disabled=preview.disabled=!stage;
    if(stage&&(validatedDoc!==doc||validatedRevision!==doc.revision)){validatedDoc=doc;validatedRevision=doc.revision;validatedSpawn=validateCitySpawn(doc,stage.catalog);}
    const spawnCheck=stage?validatedSpawn:null;
    play.disabled=!stage||busy||!spawnCheck?.ok;
    play.title=spawnCheck&&!spawnCheck.ok?spawnCheck.error:'Walk and drive this city; return keeps the exact edit history.';
    trafficToggle.disabled=!stage||busy;collisionToggle.disabled=!stage||busy;
    trafficToggle.textContent=doc.settings.traffic?'Traffic: on':'Traffic: off';
    trafficToggle.setAttribute('aria-pressed',String(doc.settings.traffic));
    root.dataset.traffic=String(doc.settings.traffic);
    root.dataset.trafficCars=String(stage?.stats().trafficCars??0);
    info.textContent=doc.name+(doc.originalSource?' · Original fork':'')+' · '+doc.extent+' × '+doc.extent+' m · '+doc.placements.length+' objects';
    if(stage){
      const s=stage.stats();
      stats.textContent=stage.backend.toUpperCase()+' · '+s.tiles+' detail chunks · '+s.models+' models · '+s.plants+' trees'+(s.loading?' · '+s.loading+' loading':'')+
        (s.skipped?' · '+s.skipped+' outside preview or unsupported':'')+(s.failed?' · '+s.failed+' unavailable':'')+(s.deferredRoads?' · '+s.deferredRoads+' road previews deferred':'')+(doc.roadEdges.length?' · '+s.lanes+' lanes · '+s.foot+' foot lanes · '+s.signals+' signals':'');
      root.dataset.compiled=String(s.compiled.compiled);root.dataset.retainedBytes=String(s.compiled.retainedBytes);
    }
    const selectedModel=doc.placements.find(p=>p.id===selected);
    root.dataset.selected=selected??'';root.dataset.revision=String(doc.revision);
    root.dataset.originalSource=doc.originalSource?.scope??'';root.dataset.parcels=String(doc.parcels.length);root.dataset.zonedBuildings=String(doc.parcels.filter(p=>p.placementId).length);root.dataset.placements=String(doc.placements.length);root.dataset.roads=String(doc.roadEdges.length);root.dataset.roadNodes=String(doc.roadNodes.length);
    if(selectedModel&&stage)info.textContent+=' · Selected '+(selectedModel.authored?.detail?selectedModel.authored.sourceId+' (fixed site group)':stage.label(selectedModel.assetId))+' ('+selectedModel.origin+', '+selectedModel.role+')';
    root.dataset.selectedOrigin=selectedModel?.origin??'';root.dataset.selectedRole=selectedModel?.role??'';
    root.dataset.selectedPose=selectedModel?JSON.stringify({point:selectedModel.point,yaw:selectedModel.yaw}):'';
  }
  function commit(ops:CityOp[],geometry=false){
    if(stroke)abortBrush();
    if(!doc||!ops.length)return;
    const affected=history.commit(doc,ops);stage?.updateDocument(doc,geometry,affected,ops.some(op=>op.kind==='roadEdge'||op.kind==='roadNode'||op.kind==='tile'||op.kind==='roadFurniture'));autosave();refresh();
  }
  function restore(way:'undo'|'redo'){
    if(!doc)return;stopMotion();
    abortBrush();abortRoad();abortZone();lineAnchor=null;stage?.showGuideLine(null,null);stage?.clearGhost();
    const keys=history[way](doc);if(keys===null)return;
    selected=null;stage?.select(null);stage?.updateDocument(doc,true,keys);stage?.setTraffic(doc.settings.traffic);if(tool==='move')tool='select';if(tool==='place'||tool==='area'||tool==='line')void stage?.preview(model);autosave();renderTools();refresh();if(!library.hidden)void list().catch(fail);note(way==='undo'?'Undone.':'Redone.');
  }
  const undo=button('Undo',()=>restore('undo')),redo=button('Redo',()=>restore('redo'));
  undo.disabled=redo.disabled=true;
  const save=button('Save',async()=>{
    if(saveConflict){note('Changed in another tab — reopen it, or use Save as copy to keep this version.',true);return;}
    const repairing=recoveredPrimaryRevision!==null;
    await queueSave();
    if(saveConflict)return;
    note(repairing?'Recovered city repaired and saved. Backup kept.':'City saved in this browser.');
  });
  const saveAsCopy=button('Save as copy',async()=>{
    if(!doc||busy)return;
    const copy=structuredClone(doc);
    copy.id=newCityId(copy.seed);copy.name=(copy.name+' copy').slice(0,64);copy.revision=1;
    const created=await repo.create(copy);
    saveConflict=false;saveAsCopy.hidden=true;
    await open(created);
    note('Saved as a copy. The other tab version is untouched.');
  });
  saveAsCopy.hidden=true;
  const backup=button('Export',()=>{
    if(!doc)return;const url=URL.createObjectURL(new Blob([cityJSON(doc)],{type:'application/json'})),a=el('a');
    a.href=url;a.download=(doc.name.toLowerCase().replace(/[^a-z0-9]+/g,'-')||'city')+'.city.json';a.click();window.setTimeout(()=>URL.revokeObjectURL(url),30_000);
  });
  const preview=button('Preview',()=>{if(!stage)return;cancel();root.classList.add('city-editor--preview');stage.showZoning(false);resume.hidden=false;resume.focus();note('Visual preview. Play walks and drives the same city.');});
  resume.addEventListener('click',()=>{root.classList.remove('city-editor--preview');resume.hidden=true;renderZoneOverlay();stage?.canvas.focus();});
  const trafficToggle=button('Traffic: off',()=>{
    if(!doc||!stage)return;
    const enabled=!doc.settings.traffic;
    commit([{kind:'meta',name:doc.name,settings:{...doc.settings,traffic:enabled}}]);
    stage.setTraffic(enabled);refresh();
    note(enabled?'Live traffic on. Cars follow legal lanes; no pedestrians while editing.':'Traffic off. Preview cars disposed; the saved road graph is unchanged.');
  });
  trafficToggle.setAttribute('aria-pressed','false');
  let playSession:{dispose():Promise<void>}|undefined,playCamera:ReturnType<CityStage['cameraPose']>|undefined;
  const play=button('Play',async()=>{
    if(!doc||!stage||busy)return;
    const check=validateCitySpawn(doc,stage.catalog);
    if(!check.ok){note(check.error,true);return;}
    cancel();await queueSave();
    busy=true;play.disabled=true;
    const snapshot=structuredClone(doc);
    playCamera=stage.cameraPose();
    try{
      for(const remove of eventCleanups.splice(0))remove();
      await stage.dispose();stage=undefined;refresh();
      root.hidden=true;root.dataset.playing='true';
      const {playCity}=await import('./city-play.ts');
      playSession=await playCity({host,assets:options.assets,doc:snapshot,forceWebGL:options.forceWebGL,
        inspect:options.inspect??false,touch:options.touch??false,quality:options.quality,
        exit:()=>{void exitPlay();},onError:fail});
    }catch(error){
      root.hidden=false;root.dataset.playing='false';fail(error);
      await mountStage(playCamera);
    }finally{busy=false;refresh();}
  });
  async function exitPlay(){
    const session=playSession;playSession=undefined;
    try{await session?.dispose();}catch(error){fail(error);}
    root.hidden=false;root.dataset.playing='false';
    await mountStage(playCamera);
    note('Back in the editor. Document and undo history are exactly as before Play.');
  }
  const leave=button('Main menu',async()=>{await queueSave();options.exit();});
  const cities=button('Cities',async()=>{stopMotion();await queueSave();library.hidden=!library.hidden;if(!library.hidden)await list();});
  const overview=button('Overview',()=>{abortBrush();stage?.overview();stage?.canvas.focus();});
  const topView=button('Top down',()=>{abortBrush();stage?.top();stage?.canvas.focus();});
  save.disabled=backup.disabled=preview.disabled=play.disabled=trafficToggle.disabled=true;
  name.addEventListener('change',()=>{if(!doc)return;const value=name.value.trim()||'New city';if(value!==doc.name)commit([{kind:'meta',name:value,settings:doc.settings}]);});
  top.append(brand,title,name,saveLabel,cities,save,saveAsCopy,backup,undo,redo,overview,topView,trafficToggle,collisionLabel,fps,preview,play,leave);
  const newName=el('input');newName.placeholder='City name';newName.maxLength=64;newName.setAttribute('aria-label','New city name');
  const size=el('select');size.setAttribute('aria-label','City size');
  for(const extent of CITY_PRESETS){const opt=el('option',extent+' × '+extent+' m');opt.value=String(extent);size.append(opt);}
  const rows=el('div');rows.className='city-editor__list';
  const create=button('Create city',async()=>{if(busy)return;await queueSave();const next=await repo.create(createCity(Number(size.value) as typeof CITY_PRESETS[number],newName.value.trim()||'New city'));await open(next);});
  const migrate=button('Migrate saved island',async()=>{
    if(busy)return;const legacy=options.legacyDraft();
    if(!legacy)throw Error('No saved v1 island. Import a legacy JSON backup instead.');
    await queueSave();await open(await repo.create(migrateIslandDraft(legacy)));note('Saved island migrated. Original v1 save is unchanged.');
  });
  const copyScope=el('select');copyScope.setAttribute('aria-label','Original copy area');
  for(const [value,label] of [['both-islands','Both original islands (2 km)'],['neighborhood','Harbor neighborhood (512 m)']]){
    const option=el('option',label);option.value=value!;copyScope.append(option);
  }
  const copyOriginal=button('Copy Original World',async()=>{
    if(busy)return;busy=true;copyOriginal.disabled=true;create.disabled=true;migrate.disabled=true;
    const requestedName=newName.value.trim()||'Original world copy';
    try{
      await queueSave();note('Copying authored world into a separate city…');
      const existing=new Set((await repo.list()).map(c=>c.name.toLowerCase()));let label=requestedName,serial=2;
      while(existing.has(label.toLowerCase())){const suffix=' ('+serial+++')';label=requestedName.slice(0,64-suffix.length)+suffix;}
      const {copyOriginalWorld}=await import('./city-original.ts');
      const fork=copyOriginalWorld(options.assets,label,copyScope.value==='neighborhood'?'neighborhood':'both-islands');
      if(dead)return;const saved=await repo.create(fork);if(dead)return;
      busy=false;await open(saved);
      note('Original copy: '+fork.roadEdges.length+' road sections, '+fork.placements.length+' objects. Original save unchanged. See copy limitations in Cities.');
    }catch(error){fail(error);}finally{busy=false;copyOriginal.disabled=create.disabled=migrate.disabled=false;refresh();}
  });
  const copyRow=el('div');copyRow.className='city-editor__new';copyRow.append(copyScope,copyOriginal);
  const copyNotice=el('details');const copySummary=el('summary','Original-world copy coverage and limitations');copyNotice.append(copySummary,
    el('p','Editable terrain and streets, real GLBs, native variable building footprints and seeded vegetation. 4 m terrain and regenerated roads/collision are approximate; special site geometry is preserved in fixed, demolishable groups; quarry, local water, generated road details, dynamic scenes, some collision, interiors and mission logic are not identical. F139 gameplay limits apply. Original world and progress remain read-only.'));
  const file=el('input');file.type='file';file.accept='.json,application/json';file.hidden=true;file.setAttribute('aria-label','City JSON file');
  const importButton=button('Import JSON',()=>file.click());
  file.addEventListener('change',()=>{const f=file.files?.[0];file.value='';if(!f||busy)return;
    void (async()=>{if(f.size>CITY_BYTE_LIMIT)throw Error('City file is too large (16 MB maximum).');await queueSave();const text=await f.text();
      let next:CityDocument;try{next=await repo.importJSON(text);}catch(error){
        try{next=await repo.create(migrateIslandDraft(readIslandJSON(text)));}catch{throw error;}
      }await open(next);})().catch(fail);
  });
  const libraryRow=el('div');libraryRow.className='city-editor__new';libraryRow.append(newName,size,create,migrate,importButton,file);
  library.append(el('h2','Your cities'),el('p','Create a water-first city or open a saved map. Legacy islands can still be migrated or imported; the original save is never overwritten.'),libraryRow,copyRow,copyNotice,rows);
  async function list(){
    const cities=await repo.list();if(dead)return;
    rows.replaceChildren(...cities.map(savedCity=>{
      const city=doc?.id===savedCity.id?{...savedCity,name:doc.name,revision:doc.revision}:savedCity;
      const row=el('div');row.className='city-editor__new';
      const openCity=button(city.name+' · '+city.extent+' m'+(city.recovered?' · recovered':city.corrupt?' · corrupt':''),async()=>{if(busy)return;await queueSave();const loaded=await repo.load(city.id);if(!loaded)throw Error('City not found.');
        await open(loaded.doc,loaded.recovered?loaded.primaryRevision:null);
        if(loaded.recovered)note('Recovered from the previous saved revision — Save repairs the stored map, backup kept.',true);});
      const copy=button('Copy',async()=>{
        if(busy)return;busy=true;
        try{await queueSave();const next=await repo.copy(city.id);busy=false;await open(next);}
        finally{busy=false;refresh();}
      });
      copy.setAttribute('aria-label','Copy '+city.name);
      const compile=button('Compile check',async()=>{
        if(busy)return;busy=true;
        const compiler=createCityCompiler({maxChunks:64});
        try{await queueSave();const loaded=await repo.load(city.id);if(!loaded)throw Error('City not found.');
          const keys=loaded.doc.tiles.slice(0,64).map(t=>t.tx+':'+t.tz);
          if(!keys.length)keys.push('0:0');
          const installed=await compiler.compile(loaded.doc,keys);
          note('Compiled '+installed.length+' chunks for '+city.name+'.');
        }finally{compiler.invalidateAll();busy=false;refresh();}
      });
      compile.setAttribute('aria-label','Compile check '+city.name);
      const rename=button('Rename',async()=>{
        if(busy)return;const label=window.prompt('City name',city.name);if(label===null)return;
        busy=true;
        try{
          if(doc?.id===city.id&&saveConflict){
            note('Changed in another tab — reopen it before renaming.',true);return;
          }
          if(doc?.id===city.id){
            const name=label.trim().slice(0,64)||doc.name;
            if(name!==doc.name)commit([{kind:'meta',name,settings:doc.settings}]);
            await queueSave();
          }else{await queueSave();await repo.rename(city.id,label);}
          await list();note('City renamed.');
        }finally{busy=false;refresh();}
      });
      rename.setAttribute('aria-label','Rename '+city.name);
      const removeCity=button('Delete',async()=>{
        if(busy||!window.confirm('Delete city "'+city.name+'"? This cannot be undone.'))return;
        busy=true;
        try{
          await queueSave();await repo.remove(city.id);
          if(doc?.id===city.id){
            abortBrush();abortRoad();abortZone();stageToken++;
            for(const remove of eventCleanups.splice(0))remove();
            doc=undefined;saveConflict=false;recoveredPrimaryRevision=null;saveAsCopy.hidden=true;
            const previous=stage;stage=undefined;note('Closing deleted city…');await previous?.dispose();
            history=createCityHistory();name.value='';name.disabled=true;saveLabel.textContent='No city';
            save.disabled=backup.disabled=preview.disabled=play.disabled=trafficToggle.disabled=undo.disabled=redo.disabled=true;
            info.textContent='Choose or create a city';stats.textContent='';selected=null;category=null;tool='select';
            renderTools();
          }
          await list();note('City deleted.');
        }finally{busy=false;refresh();}
      });
      removeCity.setAttribute('aria-label','Delete '+city.name);
      if(city.corrupt){
        const raw=button('Export raw',async()=>{
          const text=await repo.exportRaw(city.id);
          const url=URL.createObjectURL(new Blob([text],{type:'application/json'})),a=el('a');
          a.href=url;a.download=city.id+'.raw.json';a.click();
          window.setTimeout(()=>URL.revokeObjectURL(url),30_000);
          note('Raw stored data exported. Delete the city if it cannot be salvaged.',true);
        });
        raw.setAttribute('aria-label','Export raw '+city.name);
        row.append(openCity,raw,removeCity);return row;
      }
      row.append(openCity,copy,rename,compile,removeCity);return row;
    }));
    if(!cities.length)rows.append(el('p','No cities yet.'));
  }
  function cancel(){
    stopMotion();abortBrush();abortRoad();abortZone();tool='select';category=null;renderZoneOverlay();selected=null;hover=null;lineAnchor=null;
    stage?.clearGhost();stage?.showGuideLine(null,null);stage?.showBrush(null,areaRadius);
    stage?.select(null);stage?.hover(null);renderTools();refresh();note('Selection cleared.');
  }
  function choose(next:Tool,keepSelection=false){
    stopMotion();abortBrush();abortRoad();abortZone();tool=next;renderZoneOverlay();lineAnchor=null;stage?.showGuideLine(null,null);stage?.showBrush(null,areaRadius);
    if(!keepSelection){selected=null;stage?.select(null);}
    stage?.hover(null);stage?.clearGhost();
    root.dataset.ghost='';root.dataset.previewYaw=String(yaw);
    if(next==='place'||next==='line'||next==='area'){root.dataset.ghost='loading';void stage?.preview(model);}
    if(next==='move'&&selected&&doc){const p=doc.placements.find(p=>p.id===selected);if(p){root.dataset.ghost='loading';void stage?.preview(p.assetId,p);}}
    renderTools();stage?.canvas.focus({preventScroll:true});
    note(isZone(next)?'Paint dry frontage lots. Right-click erases; drag to paint, Esc cancels.':next==='zone-select'?'Select a parcel to inspect, pin or convert.':isRoad(next)?(next==='road-roundabout'?'Choose a centre for a one-way roundabout.':next==='road-upgrade'||next==='road-remove'||next==='road-reshape'?'Select an existing road.':next==='road-freehand'?'Drag a road centreline, release to build.':'Choose a road start point.'):isBrush(next)?'Click or drag a terrain stroke. Release to apply; Esc cancels.':next==='sample'?'Click dry ground to sample the target height.':next==='eyedropper'?'Click a placed catalog object to reuse its asset and pose.':next==='place'?'Click to place. Q/E or R rotates, Esc cancels.':next==='line'?'Click the line start, then the end. One undo step.':next==='area'?'Click to scatter seeded vegetation. One undo step.':next==='move'?'Click the new position for the selected object. Esc cancels.':next==='spawn'?'Click dry ground to place the start point.':next==='demolish'?'Select an object, then confirm removal.':'Click an object to select, then Move (M); drag to pan.');
  }
  function applyObjectPlan(plan:ObjectPlan,message:string){
    if(!doc)return false;
    if(plan.error){note(plan.error+' Nothing changed.',true);return false;}
    doc.nextId=Math.max(doc.nextId,plan.nextId);commit(plan.ops,true);
    if(plan.placement){selected=plan.placement.id;stage?.select(selected);}
    renderTools();refresh();
    note(message+(plan.placed>1?' · '+plan.placed+' placed':'')+(plan.skipped?' · '+plan.skipped+' skipped (support/overlap)':'')
      +(plan.warnings.length?' · Warning: '+plan.warnings[0]:'')+' Undo restores the whole edit.',plan.warnings.length>0);
    return true;
  }
  function canTransform(p:Placement|undefined):boolean{
    return !!p&&!p.authored?.detail&&!p.parcelId&&(p.origin==='manual'||p.role==='road-fixture');
  }
  function beginMove(){
    const current=doc?.placements.find(p=>p.id===selected);
    if(!canTransform(current)){note('Select a movable manual object or override a road fixture first.',true);return;}
    choose('move',true);stage?.canvas.focus();
  }
  const categories:Category[]=['Terrain','Roads','Zones','Objects','Demolish'];
  let lastAssetGridKey='';
  function renderTools(){
    const oldGrid=tools.querySelector<HTMLElement>('.city-editor__object-grid');
    const oldScroll=oldGrid?.scrollLeft??0;
    stageHost.querySelector('.city-editor__road-review')?.remove();
    const active=!!stage;
    const controls:HTMLElement[]=[];
    const b=(label:string,fn:()=>void,pressed?:boolean,icon:CityToolIcon='select')=>{
      const element=button(label,fn);element.disabled=!active;
      element.replaceChildren(cityToolIcon(icon),el('span',label));element.classList.add('city-editor__tool');
      if(pressed!==undefined)element.setAttribute('aria-pressed',String(pressed));
      return element;
    };
    function selectedActions(){
      const current=doc?.placements.find(p=>p.id===selected);if(!current||!stage)return null;
      const bar=el('div');bar.className='city-editor__selected';
      bar.append(el('strong','Selected: '+stage.label(current.assetId)+' · '+current.origin+' · '+current.role
        +(current.scale!==1?' · '+current.scale+'×':'')));
      if(canTransform(current)){
        bar.append(b('Move',beginMove,tool==='move','objects'),
          b('Rotate -15°',()=>rotate(-1,true),undefined,'rotate'),
          b('Rotate +15°',()=>rotate(1,true),undefined,'rotate'),
          b('Duplicate',()=>{if(doc&&stage)applyObjectPlan(planDuplicateObject(doc,stage.catalog,current.id),'Object duplicated.');},undefined,'objects'));
        const variants=scaleVariants(objectEntry(stage.catalog,current.assetId));
        if(variants.length>1)bar.append(b('Scale',()=>{
          if(!doc||!stage)return;
          const next=variants[(variants.indexOf(current.scale)+1)%variants.length]!;
          applyObjectPlan(planScaleObject(doc,stage.catalog,current.id,next),'Object scaled to '+next+'×.');
        },undefined,'objects'));
      }else bar.append(el('small',current.authored?.detail?'Fixed site group':'Protected generated object; use Zones to convert to manual.'));
      const roles=poiRolesFor(stage.catalog,current);
      if(roles.length||current.poi){
        const field=el('label','Functional POI');field.className='city-editor__poi-field';
        const select=el('select');select.setAttribute('aria-label','Functional POI');
        const none=el('option','Decorative only');none.value='';select.append(none);
        for(const role of roles){const opt=el('option',POI_NAMES[role]);opt.value=role;select.append(opt);}
        select.value=current.poi??'';
        select.addEventListener('change',()=>{
          if(!doc||!stage)return;
          const live=doc.placements.find(p=>p.id===current.id);if(!live)return;
          const {poi:old,...rest}=live;
          const next:Placement={...rest,...(isPoiRole(select.value)?{poi:select.value}:{})};
          const ops:CityOp[]=[{kind:'placement',id:live.id,value:next}];
          const parcel=next.poi&&live.parcelId?doc.parcels.find(p=>p.id===live.parcelId):undefined;
          if(parcel&&!parcel.pinned)ops.push({kind:'parcel',id:parcel.id,value:{...parcel,pinned:true}});
          commit(ops,false);
          if(next.poi){
            const validator=createCityStandingValidator(doc,stage.catalog);
            const index=createCityPoiIndex(doc,stage.catalog,cityWorldSource(doc,validator.support,validator.solids),validator);
            const issue=index.issues.find(i=>i.id===next.id);
            note(issue?'POI assigned but inactive: '+issue.reason:'Functional '+POI_NAMES[next.poi]+' assigned.',!!issue);
          }else note('Object is decorative only.');
          renderTools();
        });
        field.append(select);bar.append(field);
      }
      if(current.role==='vehicle-spawn'){
        const sites=doc!.placements.filter(p=>p.poi&&isPoiStockCompatible(current,p.poi)&&Math.hypot(p.point.x-current.point.x,p.point.z-current.point.z)<=45);
        if(sites.length||current.stockFor){
          const field=el('label','Service inventory');field.className='city-editor__poi-field';const select=el('select');select.setAttribute('aria-label','Service inventory');const none=el('option','Public / free vehicle');none.value='';select.append(none);
          for(const site of sites){const opt=el('option',POI_NAMES[site.poi!]+' · '+stage.label(site.assetId));opt.value=site.id;select.append(opt);}select.value=current.stockFor??'';
          select.addEventListener('change',()=>{if(!doc)return;const live=doc.placements.find(p=>p.id===current.id);if(!live)return;const {stockFor:old,...rest}=live;commit([{kind:'placement',id:live.id,value:{...rest,...(select.value?{stockFor:select.value}:{})}}],false);if(select.value&&stage){const validator=createCityStandingValidator(doc,stage.catalog);const index=createCityPoiIndex(doc,stage.catalog,cityWorldSource(doc,validator.support,validator.solids),validator);const active=index.inventoryOwner.get(live.id)?.id===select.value;note(active?'Vehicle assigned to service inventory.':'Inventory link saved but inactive: use a clear berth within 30 m of the site.',!active);}else note('Vehicle is public / free.');renderTools();});field.append(select);bar.append(field);
        }
      }
      bar.append(b('Delete',()=>remove(),undefined,'demolish'));
      return bar;
    }
    if(!category){
      controls.push(b('Select',()=>choose('select'),tool==='select'),...categories.map((cat,i)=>{
        const item=b(cat,()=>{category=cat;choose(cat==='Demolish'?'demolish':cat==='Roads'?'road-straight':cat==='Zones'?'zone-brush':'select');},false,(['terrain','roads','zones','objects','demolish'] as const)[i]!);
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
        const icons:CityToolIcon[]=['straight','curve','freehand','grid','upgrade','demolish','reshape','roundabout'];
        for(const [i,[mode,label]] of Object.entries(roadModes).entries())controls.push(b(label,()=>choose(mode as RoadTool),tool===mode,icons[i]!));
        if(tool==='road-upgrade'||tool==='road-remove'){
          const apply=b(tool==='road-upgrade'?'Apply upgrade':'Confirm removal',()=>tool==='road-upgrade'?upgrade(false):removeRoad(),undefined,'confirm');apply.disabled=!roadSelection;controls.push(apply);
          if(tool==='road-upgrade'){const current=doc?.roadEdges.find(e=>e.id===roadSelection),p=current&&roadProfile(current.profile);const reverse=b('Reverse direction',()=>upgrade(true),undefined,'reverse');reverse.disabled=!p||p.id==='roundabout'||p.backward>0||p.forward===0;controls.push(reverse);}
        }
        if(roadPending||tool==='road-upgrade'&&roadSelection){
          const review=el('div');review.className='city-editor__road-review';
          if(roadPending||upgradePreview&&!upgradePreview.error){
            const plan=roadPending?.plan??upgradePreview!;
            if(roadPending)review.append(b('Confirm road edit',confirmRoad,undefined,'confirm'));review.append(b('Cancel road edit',cancelRoadEdit,undefined,'cancel'));
            const details=el('small',roadReviewText(plan)+(plan.relocated.length?' · Moved: '+plan.relocated.join(', '):'')+(plan.removed.length?' · Removed: '+plan.removed.join(', '):'')+(plan.vacant.length?' · Vacant: '+plan.vacant.join(', '):'')+(plan.changedBuildings.length?' · Updated: '+plan.changedBuildings.join(', '):'')+(plan.remapped.length?' · Remapped: '+plan.remapped.join(', '):''));review.append(details);
          }else review.append(b('Cancel road edit',cancelRoadEdit,undefined,'cancel'));
          stageHost.append(review);
        }
        if(tool!=='road-remove'){
          const settings=el('div');settings.className='city-editor__road-options';
          const profiles=el('div');profiles.className='city-editor__road-profiles';profiles.setAttribute('aria-label','Road profiles');
          const profileIcons:CityToolIcon[]=['roads','oneway','oneway','avenue','avenue','gravel','path','bridge'];
          ROAD_PROFILES.forEach((p,i)=>{
            const item=b(p.label,()=>{roadProfileId=p.id;if(tool!=='road-upgrade')abortRoad();renderTools();if(tool==='road-upgrade')previewUpgrade();},roadProfileId===p.id,profileIcons[i]!);
            item.title=p.label+' · '+(p.forward+p.backward)+' lanes · '+p.speed+' km/h';profiles.append(item);
          });
          if(tool!=='road-reshape'&&tool!=='road-roundabout')settings.append(profiles);
          if(isConstruct()||tool==='road-reshape'||tool==='road-roundabout'){
            const toggle=el('div');toggle.className='city-editor__snap-options';
            toggle.append(el('strong','Snapping'));
            for(const [key,label] of [['grid','Grid'],['angle','Angle'],['length','Length'],['roads','Existing roads']] as const){
              const input=el('input');input.type='checkbox';input.checked=snaps[key];input.setAttribute('aria-label','Snap '+label.toLowerCase());
              input.addEventListener('change',()=>{snaps[key]=input.checked;});const wrap=el('label');wrap.append(input,document.createTextNode(label));toggle.append(wrap);
            }
            if(tool==='road-grid'){const label=el('label','Block spacing (m)'),input=el('input');input.type='number';input.min='20';input.max='80';input.step='4';input.value=String(gridSpacing);input.setAttribute('aria-label','Block spacing');input.addEventListener('change',()=>{gridSpacing=Math.max(20,Math.min(80,Number(input.value)||36));input.value=String(gridSpacing);});label.append(input);toggle.append(label);}
            if(tool==='road-roundabout'){const label=el('label','Radius (m)'),input=el('input');input.type='number';input.min='12';input.max='48';input.step='1';input.value=String(roundaboutRadius);input.setAttribute('aria-label','Roundabout radius');input.addEventListener('change',()=>{roundaboutRadius=Math.max(12,Math.min(48,Number(input.value)||24));input.value=String(roundaboutRadius);cancelRoadEdit();});label.append(input);toggle.append(label);}
            settings.append(toggle);
          }
          controls.push(settings);
        }
      }else if(category==='Objects'&&stage&&doc){
        const panel=el('div');panel.className='city-editor__object-panel';
        const modes=el('div');modes.className='city-editor__object-modes';
        // Keep the city visible: put navigation and tools in the same compact row.
        modes.append(...controls.splice(0),
          b('Select object',()=>choose('select'),tool==='select'),
          b('Eyedropper',()=>choose('eyedropper'),tool==='eyedropper','sample'),
          b('Place',()=>choose('place'),tool==='place','objects'),
          b('Line',()=>choose('line'),tool==='line','straight'),
          b('Area scatter',()=>choose('area'),tool==='area','terrain'),
          b('Cancel / Esc',cancel,undefined,'cancel'),
        );
        loadAssetPrefs();
        const search=el('input');search.type='search';search.placeholder='Search '+stage.assets.length+' assets…';
        search.value=objectQuery;search.setAttribute('aria-label','Search assets');
        search.addEventListener('input',()=>{const caret=search.selectionStart??search.value.length;objectQuery=search.value;assetPageIndex=0;renderTools();
          const again=tools.querySelector<HTMLInputElement>('input[aria-label="Search assets"]');
          again?.focus();again?.setSelectionRange(caret,caret);});
        const catSelect=el('select');catSelect.setAttribute('aria-label','Asset category');
        for(const value of ['',...objectCategories(stage.catalog)]){
          const opt=el('option',value?value.replace(/\//g,' / '):'All categories');opt.value=value;catSelect.append(opt);
        }
        catSelect.value=objectCategory;
        catSelect.addEventListener('change',()=>{objectCategory=catSelect.value;assetPageIndex=0;renderTools();});
        const roleSelect=el('select');roleSelect.setAttribute('aria-label','Asset role filter');
        for(const [value,label] of [['','All roles'],['static','Static'],['vehicle-spawn','Vehicle spawn'],['actor-marker','Actor marker']] as const){
          const opt=el('option',label);opt.value=value;roleSelect.append(opt);
        }
        roleSelect.value=objectRole;
        roleSelect.addEventListener('change',()=>{objectRole=roleSelect.value;assetPageIndex=0;renderTools();});
        const filters=el('div');filters.className='city-editor__object-filters';
        filters.append(search,catSelect,roleSelect);
        for(const [view,label] of [['all','All assets'],['favorites','Favorites'],['recent','Recent']] as const){
          const tab=button(label,()=>{assetView=view;assetPageIndex=0;renderTools();});
          tab.setAttribute('aria-pressed',String(assetView===view));filters.append(tab);
        }
        const entry=objectEntry(stage.catalog,model);
        const options=el('div');options.className='city-editor__object-options';
        if(entry&&entry.roles.length>1&&!model.startsWith('legacy:')){
          const roleLabel=el('span','Place as:');options.append(roleLabel);
          for(const role of entry.roles)options.append(b(role,()=>{placeRole=role;renderTools();},placeRole===role,'objects'));
        }
        const variants=model.startsWith('legacy:')?[1]:scaleVariants(entry);
        if(variants.length>1){
          const scaleLabel=el('label','Scale ');
          const scaleSelect=el('select');scaleSelect.setAttribute('aria-label','Object scale');
          for(const value of variants){const opt=el('option',value+'×');opt.value=String(value);scaleSelect.append(opt);}
          scaleSelect.value=String(objectScale);
          scaleSelect.addEventListener('change',()=>{objectScale=Number(scaleSelect.value);
            if(hover&&stage)stage.showGhost(hover,yaw,stage.canPlace(model,hover,yaw,objectScale,placeRole),objectScale);});
          scaleLabel.append(scaleSelect);options.append(scaleLabel);
        }
        for(const [label,get,set] of [['Grid snap',()=>snapGrid,(v:boolean)=>snapGrid=v],
          ['Angle snap',()=>snapAngle,(v:boolean)=>snapAngle=v]] as const){
          const input=el('input');input.type='checkbox';input.checked=get();
          input.setAttribute('aria-label',label);
          input.addEventListener('change',()=>set(input.checked));
          const wrap=el('label');wrap.append(input,document.createTextNode(label));options.append(wrap);
        }
        if(tool==='place'||tool==='line')options.append(b('Rotate 15°',()=>rotate(),undefined,'rotate'));
        if(tool==='area'){
          const wrap=el('label','Radius '+areaRadius+' m');
          const range=el('input');range.type='range';range.min='8';range.max='48';range.step='4';
          range.value=String(areaRadius);range.setAttribute('aria-label','Scatter radius');
          range.addEventListener('input',()=>{areaRadius=Number(range.value);wrap.firstChild!.textContent='Radius '+areaRadius+' m ';});
          wrap.append(range);options.append(wrap);
        }
        const results=browserAssets(stage.catalog,assetPrefs,assetView,objectQuery,objectCategory,objectRole);
        const page=assetPage(results,assetPageIndex);assetPageIndex=page.page;
        const grid=el('div');grid.className='city-editor__object-grid';
        grid.setAttribute('aria-label','Asset catalog');root.dataset.objectResults=String(results.length);
        grid.addEventListener('wheel',e=>{
          if(!e.ctrlKey&&Math.abs(e.deltaY)>Math.abs(e.deltaX)&&grid.scrollWidth>grid.clientWidth){
            e.preventDefault();grid.scrollLeft+=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?grid.clientWidth:1);
          }
        },{passive:false});
        for(const id of page.ids){
          const result=objectEntry(stage.catalog,id)!;
          const label=stage.label(id)+(id.startsWith('legacy:')?' (legacy)':'');
          const card=el('div');card.className='city-editor__asset-card';
          const item=button('',()=>{
            model=id;placeRole=!id.startsWith('legacy:')&&objectRole&&result.roles.includes(objectRole as never)?objectRole:'static';
            if(id.startsWith('legacy:')||!scaleVariants(result).includes(objectScale))objectScale=1;
            recordAsset(id);choose(tool==='line'||(tool==='area'&&result.category==='vegetation')?tool:'place');
          });
          item.className='city-editor__object';item.dataset.asset=id;
          const dimensions=result.dimensions.map((n,i)=>n*objectSourceScale(id)[i]!);
          item.title=label+' · '+result.category+' · '+dimensions.map(n=>n.toFixed(1)).join(' × ')+' m · '+result.roles.join(', ');
          item.setAttribute('aria-label',label);
          item.setAttribute('aria-pressed',String(model===id&&(tool==='place'||tool==='line'||tool==='area')));
          item.append(assetThumbnail(id),el('span',label),el('small',dimensions.map(n=>n.toFixed(1)).join(' × ')+' m · '+result.category));
          const star=button(assetPrefs.favorites.includes(id)?'★':'☆',()=>{
            assetPrefs=favoriteAsset(assetPrefs,id);saveAssetPrefs();renderTools();
            tools.querySelector<HTMLButtonElement>('[data-favorite="'+CSS.escape(id)+'"]')?.focus({preventScroll:true});
          });
          star.className='city-editor__favorite';star.dataset.favorite=id;
          star.setAttribute('aria-label','Favorite '+label);star.setAttribute('aria-pressed',String(assetPrefs.favorites.includes(id)));
          card.append(item,star);grid.append(card);
        }
        if(!results.length)grid.append(el('p',assetView==='favorites'?'No matching favorites. Star an asset to save it.':assetView==='recent'?'No matching recently used assets.':'No matching assets.'));
        const pager=el('div');pager.className='city-editor__asset-pages';
        const navigate=(direction:number)=>{
          assetPageIndex+=direction;renderTools();
          const buttons=tools.querySelectorAll<HTMLButtonElement>('.city-editor__asset-pages button:not(:disabled)');
          (direction>0?buttons[buttons.length-1]:buttons[0])?.focus({preventScroll:true});
        };
        const prev=button('‹ Previous',()=>navigate(-1));prev.disabled=page.page===0;
        const next=button('Next ›',()=>navigate(1));next.disabled=page.page===page.count-1;
        const count=el('span',results.length?(page.page*ASSET_PAGE_SIZE+1)+'–'+Math.min(results.length,(page.page+1)*ASSET_PAGE_SIZE)+' of '+results.length+' assets':'0 assets');
        count.setAttribute('aria-live','polite');pager.append(prev,count,next);
        const header=el('div');header.className='city-editor__asset-header';header.append(modes,options);
        const filterRow=el('div');filterRow.className='city-editor__asset-header';filterRow.append(filters,pager);
        panel.append(header,filterRow,grid);

        controls.push(panel);
      }else if(category==='Demolish'){
        controls.push(b('Pick object',()=>choose('demolish'),tool==='demolish'),b('Pick road',()=>choose('road-remove'),tool==='road-remove','roads'));
        const del=b('Remove selected',()=>tool==='road-remove'?removeRoad():remove(),undefined,'demolish');del.disabled=tool==='road-remove'?!roadSelection:!selected;controls.push(del);
      }else if(category==='Zones'&&doc&&stage){
        const modes=el('div');modes.className='city-editor__zone-modes';
        const icons:Record<ZoneMode,CityToolIcon>={'zone-brush':'paint','zone-marquee':'marquee','zone-fill':'fill','zone-erase':'demolish'};
        for(const [mode,label] of Object.entries(zoneModes))modes.append(b(label,()=>choose(mode as ZoneMode),tool===mode,icons[mode as ZoneMode]));
        modes.append(b('Inspect parcel',()=>choose('zone-select'),tool==='zone-select','select'));
        controls.push(modes);
        const panel=el('div');panel.className='city-editor__zone-panel';
        const kinds=el('div');kinds.className='city-editor__zone-kinds';
        for(const kind of ZONING_KINDS){
          const item=b(kind[0]!.toUpperCase()+kind.slice(1),()=>{zoneKind=kind;if(kind==='industrial')zoneDensity=1;choose(isZone(tool)&&tool!=='zone-erase'?tool:'zone-brush');},zoneKind===kind,kind);
          item.style.setProperty('--zone-color',ZONE_COLORS[kind]);kinds.append(item);
        }
        const controlsRow=el('div');controlsRow.className='city-editor__zone-options';
        const density=el('label','Density '),selector=el('select');selector.setAttribute('aria-label','Zone density');
        for(const [n,label] of ['Low','Medium','High'].entries()){const op=el('option',label);op.value=String(n+1);selector.append(op);}
        selector.value=String(zoneDensity);selector.onchange=()=>{zoneDensity=Number(selector.value) as 1|2|3;abortZone();renderTools();};
        density.append(selector);
        const radius=el('label','Brush radius '),range=el('input');range.type='range';range.min='2';range.max='40';range.step='2';range.value=String(zoneRadius);range.setAttribute('aria-label','Zone brush radius');const radiusLabel=el('span',zoneRadius+' m');
        range.oninput=()=>{zoneRadius=Number(range.value);radiusLabel.textContent=zoneRadius+' m';};radius.append(range,radiusLabel);
        const overlay=el('label','Keep overlay visible '),check=el('input');check.type='checkbox';check.checked=zoneOverlay;check.setAttribute('aria-label','Keep zone overlay visible');check.onchange=()=>{zoneOverlay=check.checked;renderZoneOverlay();};overlay.append(check);
        controlsRow.append(density,radius,overlay);
        const counts=el('small',doc.parcels.length+' parcels · '+doc.parcels.filter(p=>p.placementId).length+' grown · '+doc.parcels.filter(p=>!p.placementId).length+' vacant');
        const entries=zoningAssets(stage.catalog,zoneKind,zoneDensity),limit=entries.every(e=>e.zoning?.density!==(zoneDensity===3?'high':zoneDensity===2?'medium':'low'));
        if(limit)counts.textContent+=' · No exact density model: smaller approved buildings may grow.';
        const parcel=doc.parcels.find(p=>p.id===zoneSelected);
        if(parcel){const row=el('div');row.className='city-editor__zone-options city-editor__zone-inspect';row.append(el('strong',parcel.pinned?'Pinned parcel':'Selected parcel'),b(parcel.pinned?'Unpin':'Pin',()=>ownZone('pin'),parcel.pinned,'pin'));
          const manual=b('Convert to manual',()=>ownZone('manual'),undefined,'objects');manual.disabled=!parcel.placementId;row.append(manual);
          const building=doc.placements.find(p=>p.id===parcel.placementId),entry=building&&stage.catalog.get(building.assetId),z=doc.zones.find(z=>z.id===parcel.zoneId);
          if(entry)row.append(el('span',entry.label+' · built '+(entry.zoning?.density??'unclassified')+' / requested '+(z?.density===3?'high':z?.density===2?'medium':'low')));
          if(parcel.vacancy)row.append(el('span',parcel.vacancy));
          const regrow=b(parcel.placementId?'Regrow building':'Retry growth',()=>{if(!doc)return;const z=doc.zones.find(z=>z.id===parcel.zoneId);if(z&&z.kind!=='vegetation'){const p=parcel.points.reduce((sum,p)=>({x:sum.x+p.x/parcel.points.length,z:sum.z+p.z/parcel.points.length}),{x:0,z:0});finishZone({mode:'zone-brush',points:[p],radius:0,kind:z.kind,density:z.density,parcelId:parcel.id});}},undefined,'confirm');regrow.disabled=parcel.pinned||building?.origin==='manual';row.append(regrow);panel.append(row);
        }
        if(zonePending){const pending=el('div');pending.className='city-editor__zone-options city-editor__zone-inspect';
          pending.append(el('strong','Remove '+zonePending.plan.removed+' generated building(s)?'),b('Confirm zoning edit',()=>{if(zonePending&&doc?.revision===zonePending.revision)applyZone(zonePending.plan);else{abortZone();renderTools();note('City changed; preview the edit again.',true);}},undefined,'confirm'),
          b('Keep buildings',()=>{abortZone();renderTools();note('Zoning edit cancelled.');},undefined,'cancel'));panel.append(pending);}
        panel.prepend(kinds,controlsRow,counts);controls.push(panel);
      }else controls.push(el('span','Choose a tool.'));
    }
    const inspector=(!category||category==='Objects')?selectedActions():null;
    selectionInspector.replaceChildren(...(inspector?[inspector]:[]));selectionInspector.hidden=!inspector;
    const brushPanel=controls.findIndex(control=>control.classList.contains('city-editor__brush-settings')||control.classList.contains('city-editor__road-options')||control.classList.contains('city-editor__zone-panel')||control.classList.contains('city-editor__selected'));
    if(category!=='Objects'||!stage||!doc){if(brushPanel<0)controls.push(b('Cancel / Esc',cancel,undefined,'cancel'));else controls.splice(brushPanel,0,b('Cancel / Esc',cancel,undefined,'cancel'));}
    const gridKey=JSON.stringify([assetView,objectQuery,objectCategory,objectRole,assetPageIndex]);
    tools.replaceChildren(...controls);
    const newGrid=tools.querySelector<HTMLElement>('.city-editor__object-grid');
    if(newGrid&&oldGrid&&gridKey===lastAssetGridKey)newGrid.scrollLeft=oldScroll;
    lastAssetGridKey=gridKey;
  }
  function rotate(direction=1,forceSelected=false){
    if(selected&&doc&&stage&&(forceSelected||tool==='select'||tool==='move')){
      const current=doc.placements.find(p=>p.id===selected);
      if(!canTransform(current)){note('This object is protected and cannot be rotated here.',true);return;}
      if(applyObjectPlan(planRotateObject(doc,stage.catalog,selected,direction*Math.PI/12),'Object rotated.')&&tool==='move'){
        const moved=doc.placements.find(p=>p.id===selected);
        if(moved&&hover){const check=stage.placementCheck({...moved,point:hover},moved.id);stage.showGhost(hover,moved.yaw,check.ok,moved.scale);}
      }
      return;
    }
    if(tool!=='place'&&tool!=='line')return;
    yaw=snapObjectYaw(yaw+direction*Math.PI/12,snapAngle);
    if(hover&&stage)stage.showGhost(hover,yaw,stage.canPlace(model,hover,yaw,objectScale,placeRole),objectScale);
  }
  function objectShortcut(e:KeyboardEvent){
    if(e.ctrlKey||e.metaKey||e.altKey||root.classList.contains('city-editor--preview'))return false;
    const key=e.key.toLowerCase();
    if(key==='m'&&selected){e.preventDefault();if(!e.repeat)beginMove();return true;}
    if(['q','e','r'].includes(key)&&(tool==='place'||tool==='line'||((tool==='select'||tool==='move')&&selected))){
      e.preventDefault();
      stage?.canvas.focus({preventScroll:true});
      if(!e.repeat){
        if((key==='q'||key==='e')&&(tool==='place'||tool==='line'))startRotation(key);
        else rotate(key==='q'?-1:1);
      }
      return true;
    }
    return false;
  }
  function remove(){
    if(!doc||!selected)return;
    const id=selected;
    if(applyObjectPlan(planDeleteObject(doc,id),'Object removed.')){
      selected=null;stage?.select(null);renderTools();refresh();
    }
  }
  function pickAt(event:PointerEvent,apply:boolean){
    if(!stage||!doc||root.classList.contains('city-editor--preview'))return;
    if(tool==='zone-select'){if(apply){const hit=stage.pick(event.clientX,event.clientY);const object=doc.placements.find(p=>p.id===hit.id);const parcel=doc.parcels.find(p=>p.id===object?.parcelId);const point=parcel?parcel.points.reduce((sum,p)=>({x:sum.x+p.x/parcel.points.length,z:sum.z+p.z/parcel.points.length}),{x:0,z:0}):hit.point;if(point)selectZone(point);}return;}
    if(isRoad(tool)){
      if(roadPending)return;
      if(tool==='road-upgrade'||tool==='road-remove'||tool==='road-reshape'){if(apply)selectRoad(stage.roadAt(event.clientX,event.clientY)?.id??null);return;}
      const p=stage.pickTerrain(event.clientX,event.clientY);if(p&&Math.abs(p.x)<doc.extent/2&&Math.abs(p.z)<doc.extent/2){if(tool==='road-roundabout')roundabout(p,apply);else if(apply)roadClick(p);else previewRoad(p);}return;
    }
    const hit=stage.pick(event.clientX,event.clientY);
    const raw=hit.point&&Math.abs(hit.point.x)<doc.extent/2&&Math.abs(hit.point.z)<doc.extent/2?hit.point:null;
    hover=raw?snapObjectPoint(raw,snapGrid&&(tool==='place'||tool==='line'||tool==='move')):null;
    if(tool==='place'||tool==='line'||tool==='area'||tool==='move'){
      const moving=tool==='move'?doc.placements.find(p=>p.id===selected):undefined;
      const assetId=moving?.assetId??model;
      const role=moving?(moving.origin==='generated'?'static':moving.role):placeRole;
      const scale=moving?.scale??objectScale;
      const useYaw=moving?.yaw??(apply&&snapAngle?snapObjectYaw(yaw,true):yaw);
      const check=hover?stage.placementCheck({assetId,point:hover,yaw:useYaw,scale,role,...(moving?.authored?{authored:moving.authored}:{})},moving?.id):null;
      const valid=!!check?.ok;
      stage.showGhost(tool==='area'?null:hover,useYaw,valid,scale);
      if(tool==='area')stage.showBrush(hover,areaRadius);
      if(tool==='line')stage.showGuideLine(lineAnchor,hover);
      root.dataset.ghost=stage.ghostReady()?(valid?'valid':'invalid'):'loading';
      if(apply){
        if(!hover){note('Click inside the map.',true);return;}
        if(tool==='line'&&!lineAnchor){lineAnchor=hover;note('Line start set. Click the end.');return;}
        if(tool!=='area'&&!stage.ghostReady()){note('Model is still loading.',true);return;}
        if(tool==='place'){
          if(applyObjectPlan(planPlaceObject(doc,stage.catalog,
            {assetId:model,point:hover,yaw:useYaw,scale:objectScale,role:placeRole}),'Object placed.'))
            stage.showGhost(hover,yaw,false,objectScale);
        }else if(tool==='line'&&lineAnchor){
          const anchor=lineAnchor;lineAnchor=null;stage.showGuideLine(null,null);
          applyObjectPlan(planLineObjects(doc,stage.catalog,
            {assetId:model,yaw:useYaw,scale:objectScale,role:placeRole},anchor,hover),'Line placed.');
        }else if(tool==='area'){
          const entry=objectEntry(stage.catalog,model);
          if(entry?.category!=='vegetation'){note('Area scatter is for vegetation; pick a plant first.',true);return;}
          applyObjectPlan(planAreaObjects(doc,stage.catalog,
            {assetId:model,yaw,scale:objectScale,role:'static'},hover,areaRadius),'Vegetation scattered.');
        }else if(tool==='move'&&selected){
          if(applyObjectPlan(planMoveObject(doc,stage.catalog,selected,hover),'Object moved.')){
            choose('select',true);note('Object moved. Undo restores its previous position.');
          }
        }
      }else if(check&&!check.ok)note(check.errors[0]!,true);
      else if(check?.warnings.length)note('Warning: '+check.warnings[0]);
    }else if(apply&&tool==='sample'&&hover){
      const ground=cityGround(doc,hover);
      if(ground.surface==='water'){note('Sample height on dry ground.',true);return;}
      brush.target=Math.round(ground.y*1000)/1000;choose(sampleReturn);note('Sampled '+brush.target+' m. Click or drag to apply.');
    }else if(apply&&tool==='spawn'&&hover){if(cityGround(doc,hover).surface==='water'){note('Start point requires dry land.',true);return;}commit([{kind:'spawn',value:hover}]);note('Start point saved.');}
    else if(tool==='eyedropper'){
      if(!apply){stage.hover(hit.id);return;}
      const picked=sampleAsset(stage.catalog,doc.placements.find(p=>p.id===hit.id));
      if('error' in picked){note(picked.error,true);return;}
      model=picked.assetId;placeRole=picked.role;objectScale=picked.scale;yaw=picked.yaw;
      category='Objects';assetView='all';objectQuery=model;objectCategory='';objectRole='';assetPageIndex=0;
      recordAsset(model);choose('place');note('Sampled '+stage.label(model)+' · '+placeRole+' · '+objectScale+'×. Click to place.');
    }
    else if(tool==='select'||tool==='demolish'){if(apply){selected=hit.id;stage.hover(null);stage.select(selected);renderTools();refresh();
      const p=doc.placements.find(p=>p.id===selected);
      note(p?'Selected '+stage.label(p.assetId)+' · '+p.origin+' · '+p.role+(canTransform(p)?' · Move (M), rotate (Q/E).':'.'):'No object selected.');}else stage.hover(hit.id);}
  }
  const eventCleanups:(()=>void)[]=[];
  function bind(v:CityStage){
    const c=v.canvas;let lastHover=0;let gesture:{id:number;button:number;x:number;y:number;travel:number;brushing:boolean;roadDrag:boolean;roadStart:Point|null;zoning:boolean;handle:RoadHandle|null}|undefined;
    const on=<K extends keyof HTMLElementEventMap>(type:K,handler:(e:HTMLElementEventMap[K])=>void,opts?:AddEventListenerOptions)=>{
      c.addEventListener(type,handler,opts);eventCleanups.push(()=>c.removeEventListener(type,handler,opts));
    };
    const held=new Set<string>(),rotating=new Set<string>();
    const movementKeys=['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright'];
    let velocity={x:0,y:0},motionFrame=0,lastMotion=0,rotationAge=0,rotationDirection=0,lastCheck=0,validRotation=false;
    const direction=()=>Number(rotating.has('e'))-Number(rotating.has('q'));
    function previewYaw(now:number,force=false){
      root.dataset.previewYaw=String(yaw);
      if(!hover)return;
      if(force||now-lastCheck>=75){validRotation=v.canPlace(model,hover,yaw,objectScale,placeRole);lastCheck=now;}
      v.showGhost(hover,yaw,validRotation,objectScale);
    }
    function runMotion(){if(!motionFrame){lastMotion=performance.now();motionFrame=requestAnimationFrame(tickMotion);}}
    function tickMotion(now:number){
      motionFrame=0;
      const dt=Math.max(0,Math.min(.12,(now-lastMotion)/1000));lastMotion=now;
      const x=Number(held.has('a')||held.has('arrowleft'))-Number(held.has('d')||held.has('arrowright'));
      const y=Number(held.has('w')||held.has('arrowup'))-Number(held.has('s')||held.has('arrowdown'));
      const step=cameraMotion(velocity,x,y,dt);velocity=step.velocity;
      if(!stroke&&!zoneStroke&&!gesture?.handle&&(step.delta.x||step.delta.y)){
        v.pan(step.delta.x,step.delta.y);v.showGhost(null,yaw,false);v.showBrush(null,brush.radius);hover=null;
      }
      const d=direction();
      if(d&&(tool==='place'||tool==='line')){
        if(d!==rotationDirection){rotationDirection=d;rotationAge=0;}
        const before=rotationAge;rotationAge+=dt;yaw=snapObjectYaw(yaw+d*objectRotationDelta(before,rotationAge),false);previewYaw(now);
      }else{rotationDirection=0;rotationAge=0;}
      if(held.size||rotating.size||Math.hypot(velocity.x,velocity.y)>0)motionFrame=requestAnimationFrame(tickMotion);
    }
    startRotation=key=>{
      if(rotating.has(key))return;
      rotating.add(key);rotationAge=0;rotationDirection=direction();
      if(rotationDirection){yaw=snapObjectYaw(yaw+rotationDirection*OBJECT_TAP_RADIANS,false);previewYaw(performance.now(),true);}
      runMotion();
    };
    stopMotion=()=>{
      held.clear();rotating.clear();velocity={x:0,y:0};rotationAge=0;rotationDirection=0;
      if(motionFrame)cancelAnimationFrame(motionFrame);motionFrame=0;
    };
    function releaseKey(e:KeyboardEvent){
      const key=e.key.toLowerCase();held.delete(key);
      if(rotating.delete(key)&&!rotating.size){
        if(snapAngle)yaw=snapObjectYaw(yaw,true);
        previewYaw(performance.now(),true);
      }
    }
    window.addEventListener('keyup',releaseKey);
    const blur=()=>stopMotion();window.addEventListener('blur',blur);
    const visibility=()=>{if(document.hidden)stopMotion();};document.addEventListener('visibilitychange',visibility);
    eventCleanups.push(()=>{stopMotion();window.removeEventListener('keyup',releaseKey);window.removeEventListener('blur',blur);document.removeEventListener('visibilitychange',visibility);startRotation=()=>{};stopMotion=()=>{};});
    on('blur',blur);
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
      const zoning=e.button===0&&isZone(tool)&&!zonePending&&!root.classList.contains('city-editor--preview')&&v.terrainReady();
      const brushing=e.button===0&&isBrush(tool)&&!root.classList.contains('city-editor--preview');
      const roadDrag=e.button===0&&isConstruct()&&!roadPending&&tool!=='road-curve'&&!roadAnchor&&!root.classList.contains('city-editor--preview')&&v.terrainReady();
      const raw=roadDrag?brushPoint(e):null,roadStart=raw&&doc?roadPoint(raw,null).point:null;
      const handle=e.button===0&&tool==='road-reshape'&&!roadPending&&v.terrainReady()?v.roadHandleAt(e.clientX,e.clientY):null;
      gesture={id:e.pointerId,button:e.button,x:e.clientX,y:e.clientY,travel:0,brushing,roadDrag:!!roadStart,roadStart,zoning,handle};
      if(zoning&&isZone(tool)){const p=brushPoint(e);if(p){zoneStroke=zoneSelection(tool,[p]);queueZonePreview(zoneStroke);}}
      if(roadStart&&tool==='road-freehand'){roadAnchor=roadStart;freehand=[roadStart];}
      if(brushing&&doc&&isBrush(tool)){
        if(!v.terrainReady()){note('Terrain is updating. Wait for the preview.',true);}
        else {const p=brushPoint(e);if(p){stroke=createTerrainStroke(doc,{...brush,mode:tool},p,v.terrainFootprint);stroke.append(p);previewStroke();v.showBrush(p,brush.radius,!!stroke.blocked());}}
      }
      e.preventDefault();
    });
    function feedZone(e:PointerEvent){
      if(!zoneStroke)return;const p=brushPoint(e);if(!p)return;
      const ps=zoneStroke.points;
      if(zoneStroke.mode==='zone-marquee'){ps[1]=p;}
      else if(zoneStroke.mode!=='zone-fill'){
        const last=ps.at(-1)!,d=distance(last,p),n=Math.ceil(d/Math.max(1,zoneRadius/2));
        if(d>1&&ps.length+n<=512)for(let i=1;i<=n;i++)ps.push({x:last.x+(p.x-last.x)*i/n,z:last.z+(p.z-last.z)*i/n});
      }
      if(zoneStroke.mode!=='zone-marquee'&&zoneStroke.mode!=='zone-fill')v.showBrush(p,zoneRadius);
      queueZonePreview(zoneStroke);
    }
    on('pointermove',e=>{
      if(gesture?.id===e.pointerId){
        const dx=e.clientX-gesture.x,dy=e.clientY-gesture.y;gesture.x=e.clientX;gesture.y=e.clientY;gesture.travel+=Math.hypot(dx,dy);
        if(gesture.handle&&gesture.travel>4){const p=brushPoint(e);if(p&&performance.now()-lastHover>120){lastHover=performance.now();editHandle(gesture.handle,p,false);}}
        else if(gesture.zoning){feedZone(e);}
        else if(gesture.brushing){feedBrush(e);}
        else if(gesture.roadDrag&&gesture.travel>4){
          const p=brushPoint(e);if(p&&gesture.roadStart){
            roadAnchor=gesture.roadStart;
            if(freehand&&freehand.length<512&&distance(freehand.at(-1)!,p)>2.5)freehand.push(p);
            queueRoadPreview(p);
          }
        }
        else if(gesture.button===2&&gesture.travel>4){v.orbit(-dx,dy);v.showGhost(null,yaw,false);v.showBrush(null,brush.radius);}
        else if(gesture.button===1||gesture.button===0&&tool==='select'&&gesture.travel>4){v.pan(dx,dy);v.showGhost(null,yaw,false);v.showBrush(null,brush.radius);}
      }else if(isZone(tool)&&!zonePending&&performance.now()-lastHover>60){lastHover=performance.now();const p=brushPoint(e);if(p){if(tool!=='zone-marquee'&&tool!=='zone-fill')v.showBrush(p,zoneRadius);queueZonePreview(zoneSelection(tool,[p]));}}
      else if(isBrush(tool)&&performance.now()-lastHover>32){lastHover=performance.now();const p=brushPoint(e);v.showBrush(p,brush.radius);}
      else if(isConstruct()||tool==='road-roundabout'&&!roadPending){const p=brushPoint(e);if(p)queueRoadPreview(p);}
      else if((tool==='place'||tool==='line'||tool==='area'||tool==='move'||tool==='select'||tool==='demolish')&&performance.now()-lastHover>32){lastHover=performance.now();pickAt(e,false);}
    });
    on('pointerup',e=>{
      if(gesture?.id!==e.pointerId)return;
      const current=gesture;gesture=undefined;
      if(current.handle&&current.travel>=5){const p=brushPoint(e);if(p)editHandle(current.handle,p,true);else cancelRoadEdit();}
      else if(current.zoning&&zoneStroke){feedZone(e);finishZone(zoneStroke);}
      else if(current.button===2&&current.travel<5&&isZone(tool)&&!zonePending&&v.terrainReady()){const p=brushPoint(e);if(p)finishZone({...zoneSelection('zone-erase',[p]),radius:0});}
      else if(current.brushing){feedBrush(e);endBrush();}
      else if(current.roadDrag&&current.travel>=5&&doc&&isConstruct()){
        const p=brushPoint(e);if(p&&current.roadStart){roadAnchor=current.roadStart;const paths=roadPaths(roadPoint(p).point);constructRoad(paths);}
        if(tool==='road-freehand'&&freehand){freehand=null;roadAnchor=null;}
      }else if(current.roadDrag&&tool==='road-freehand'){abortRoad();note('Drag to draw a freehand road.');}
      else if(current.button===0&&current.travel<5&&!isZone(tool))pickAt(e,true);
      if(c.hasPointerCapture(e.pointerId))c.releasePointerCapture(e.pointerId);
    });
    on('pointercancel',()=>{gesture=undefined;abortBrush();abortRoad();abortZone();v.showGhost(null,yaw,false);});
    on('lostpointercapture',()=>{if(gesture?.brushing)abortBrush();if(gesture?.roadDrag||gesture?.handle)abortRoad();if(gesture?.zoning)abortZone();gesture=undefined;});
    on('pointerleave',()=>{if(!gesture){if(isZone(tool)&&!zonePending){window.clearTimeout(zonePreviewTimer);zonePreviewTimer=0;queuedZonePreview=null;zoneDraft=[];renderZoneOverlay();}v.showGhost(null,yaw,false);v.hover(null);v.showBrush(null,brush.radius);if(isConstruct()){window.clearTimeout(roadPreviewTimer);roadPreviewTimer=0;pendingRoadPoint=null;}}});
    on('wheel',e=>{e.preventDefault();if(stroke||zoneStroke||gesture?.handle)return;v.zoom(e.deltaY);v.showGhost(null,yaw,false);v.showBrush(null,brush.radius);},{passive:false});
    on('keydown',e=>{
      const key=e.key.toLowerCase();
      if((e.ctrlKey||e.metaKey)&&key==='z'){e.preventDefault();restore(e.shiftKey?'redo':'undo');}
      else if((e.ctrlKey||e.metaKey)&&key==='y'){e.preventDefault();restore('redo');}
      else if(key==='escape'){e.preventDefault();e.stopPropagation();if(!resume.hidden)resume.click();else if(roadPending||upgradePreview)cancelRoadEdit();else cancel();}
      else if(key==='backspace'&&isConstruct()){e.preventDefault();if(curveControl){curveControl=null;note('Choose a new curve control point.');}else abortRoad();}
      else if(objectShortcut(e))return;
      else if((e.ctrlKey||e.metaKey)&&key==='d'&&selected&&doc&&stage){e.preventDefault();applyObjectPlan(planDuplicateObject(doc,stage.catalog,selected),'Object duplicated.');}
      else if(key==='delete'&&selected){e.preventDefault();remove();}
      else if(movementKeys.includes(key)&&!e.ctrlKey&&!e.metaKey&&!e.altKey){
        e.preventDefault();if(stroke||zoneStroke)return;held.add(key);runMotion();
      }
    });
  }
  function open(next:CityDocument,recoveredPrimary:number|null=null){
    if(dead||busy)return Promise.resolve();abortBrush();abortRoad();abortZone();busy=true;const token=++stageToken;
    opening=(async()=>{
    try{
      note('Opening real 3D city…');library.hidden=true;
      for(const remove of eventCleanups.splice(0))remove();
      await stage?.dispose();stage=undefined;
      if(dead||token!==stageToken)return;
      doc=next;savedRevision=queuedRevision=next.revision;saveFailed=false;saveConflict=false;
      recoveredPrimaryRevision=recoveredPrimary;saveAsCopy.hidden=true;
      history=createCityHistory();
      saveLabel.textContent=recoveredPrimary!==null
        ?'Recovered from backup — Save to repair':'Saved · rev '+savedRevision;
      category=null;tool='select';selected=null;hover=null;zoneOverlay=false;
      if(!await mountStage(undefined,token))return;
      note('City open. Select a tool or move the free camera.');
    }catch(error){library.hidden=false;fail(error);}finally{busy=false;}
    })();return opening;
  }
  async function mountStage(pose?:ReturnType<CityStage['cameraPose']>,token?:number){
    if(!doc||dead)return false;
    const view=await createCityStage(stageHost,doc,{assets:options.assets,forceWebGL:options.forceWebGL,quality:options.quality,onError:fail,onProgress:refresh,onFPS:value=>{fps.textContent=value===null?'FPS: idle':'FPS: '+value;}});
    if(dead||(token!==undefined&&token!==stageToken)){await view.dispose();return false;}
    stage=view;bind(view);view.setCollisionBoxes(collisionToggle.checked);
    if(pose)view.setCameraPose(pose);
    view.setTraffic(doc.settings.traffic);
    renderTools();refresh();view.canvas.focus();
    return true;
  }
  // Notices are anchored to the viewport, not part of toolbar layout.
  footer.append(tools,stats);
  stageHost.append(info,hints,status,selectionInspector,library,resume);
  root.append(top,stageHost,footer);host.append(root);renderTools();
  root.addEventListener('keydown',e=>{
    if(e.target===stage?.canvas)return;
    const editing=e.target instanceof HTMLInputElement||e.target instanceof HTMLSelectElement;
    if(e.key==='Escape'){e.preventDefault();e.stopPropagation();if(!resume.hidden)resume.click();else if(!library.hidden&&doc)library.hidden=true;else cancel();}
    else if(!editing&&(e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();restore(e.shiftKey?'redo':'undo');}
    else if(!editing)objectShortcut(e);
  });
  void list().catch(fail);
  return {async dispose(){
    if(dead)return;abortBrush();abortRoad();abortZone();dead=true;stageToken++;window.clearTimeout(saveTimer);
    for(const remove of eventCleanups.splice(0))remove();
    try{await queueSave();}finally{await opening;await playSession?.dispose();await stage?.dispose();root.remove();}
  }};
}
