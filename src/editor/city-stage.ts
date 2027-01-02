import { POI_NAMES } from '../gameplay/poi-roles.ts';
import { trimFaces } from '../rendering/scenery.ts';
import { BoxHelper, Group, Mesh, EdgesGeometry, BufferAttribute, MeshBasicMaterial, Color, BufferGeometry, Float32BufferAttribute, Line, LineBasicMaterial, DoubleSide, LineSegments, ShapeUtils, Vector2, MeshStandardMaterial } from 'three/webgpu';
import type { Object3D, Object3DEventMap } from 'three/webgpu';
import { createMainScene } from '../rendering/index.ts';
import { buildCityCoast } from './city-coast.ts';
import { createSharedPropArt } from '../rendering/props.ts';
import { createEditorCatalog } from '../assets/catalog.ts';
import type { AssetRegistry } from '../assets/index.ts';
import type { QualityTier } from '../quality/index.ts';
import type { CityDocument, Placement } from './city.ts';
import { transactionTiles } from './city.ts';
import { cityToolIcon } from './city-tool-icons.ts';
import { createCityCompiler, expandDirty } from './city-compiler.ts';
import { cityChunkSurface, cityGround, createCityGroundSampler, cityOverview, cityWater, detailTileKeys } from './city-view-data.ts';
import { PROP_SIZES } from './terrain.ts';
import { createCityLotDressing, cityLotTileMesh, appendLotMesh } from './city-lot-dressing.ts';
import { cityLegacyPlants } from './legacy-plants.ts';
import { cityPlacementCollider, cityPlayPlacements, combineCityColliders } from './city-placement-art.ts';
import { playPlacementKind } from './city-traffic.ts';
import { getPlantTrunks } from '../world/vegetation.ts';
import { roadProfile, roadSupported, roadHalf, project } from './city-road-profiles.ts';
import { LEGACY_OBJECT_ASSETS, footprintCorners, objectLabel, validatePlacement } from './city-objects.ts';
import type { ObjectCandidate } from './city-objects.ts';
import type { RoadHandle } from './city-road-network.ts';
import { cityLaneGraph, roadRoute, roadDeckY, joinedRoadView } from './city-road-network.ts';
import { buildCityRoadMesh } from './city-road-mesh.ts';
import type { RoadEdge } from './city.ts';
import type { Point } from '../world/island.ts';
import type { BrushPreview, Footprint } from './city-terrain-brush.ts';
import { ZONE_COLORS } from './city-zoning.ts';
import { facadeMesh, originalDetailMesh } from './city-authored-art.ts';
import { createCityTraffic } from './city-traffic.ts';
import type { CityTraffic } from './city-traffic.ts';
import type { BuildingZone, ZonePreview } from './city-zoning.ts';

export const STARTER_ASSETS = [
  'legacy:house','legacy:minivan','legacy:pickup','procedural-village-chapel','palm-tree-a307da',
  'cobra-head-street-light-3e25b8','street-sign-post-c621b4','traffic-light-5e5ae6',
] as const;
const legacyModels = Object.fromEntries(Object.entries(LEGACY_OBJECT_ASSETS).map(([id,v])=>[id,{id:v.modelId,scale:v.scale,label:v.label}]));
type CameraPose={x:number;z:number;yaw:number;pitch:number;distance:number};
const disposeClone=(object:Object3D)=>{
  object.removeFromParent();
  object.traverse(o=>{const mesh=o as Mesh<Mesh['geometry'],Mesh['material'],Object3DEventMap&{dispose:object}>;
    if(mesh.isMesh){mesh.dispatchEvent({type:'dispose'});if(mesh.userData.cityOwnedGeometry)mesh.geometry.dispose();}});
};
const labelFor=(id:string)=>(legacyModels as Record<string,{label:string}>)[id]?.label;
type Handle={dispose():void};

/** F134 owns only editor geometry and borrowed actual GLB instances; the
 * renderer, surface materials and asset loader are the game implementations. */
export async function createCityStage(host:HTMLElement,initial:CityDocument,options:{
  assets:AssetRegistry;forceWebGL:boolean;quality:QualityTier;onError(error:unknown):void;onProgress():void;onFPS?(value:number|null):void;
}){
  let doc=initial,dead=false,dirty=true,frame=0,generation=0;
  let terrainGeneration=0,terrainQueued=false,terrainBusy=false;
  const catalog=createEditorCatalog(options.assets);
  let lotDressing=createCityLotDressing(doc,catalog),dressingSpawn=JSON.stringify(doc.spawn);
  let artChanged=()=>{};
  const scene=await createMainScene(host,{forceWebGL:options.forceWebGL,editorExtent:doc.extent,rasterCoast:buildCityCoast(doc),vegetationAssets:options.assets,dayNight:{offset:180,running:false},editorArtChanged:()=>artChanged(),onError:options.onError});
  const viewport=scene.editorViewport!;
  const canvas=host.querySelector('canvas')!;
  canvas.tabIndex=0;
  scene.setQualityTier(options.quality);
  canvas.dataset.coastUpdates='1';
  function lotStats(){canvas.dataset.lotDressed=String(lotDressing.dressedLots);canvas.dataset.lotPatches=String(lotDressing.patches.length);canvas.dataset.lotPlants=String(lotDressing.plants.length);canvas.dataset.lotParking=String(lotDressing.parkedBays);}
  lotStats();
  const compiler=createCityCompiler({maxChunks:256});
  const camera:CameraPose={x:doc.originalSource?doc.spawn?.x??0:0,z:doc.originalSource?doc.spawn?.z??0:0,yaw:.55,pitch:.94,distance:Math.min(doc.extent*.9,280)};
  let fpsTimer=0,lastFPSUpdate=0,frameTimes:number[]=[];
  function reportFPS(){
    const now=performance.now();
    if(frameTimes.length&&now-frameTimes.at(-1)!>500)frameTimes=[];
    frameTimes.push(now);frameTimes=frameTimes.filter(t=>now-t<=750).slice(-121);
    if(frameTimes.length>1&&now-lastFPSUpdate>=250){
      const value=Math.round((frameTimes.length-1)*1000/Math.max(1,now-frameTimes[0]!));
      canvas.dataset.fps=String(value);options.onFPS?.(value);lastFPSUpdate=now;
    }
    window.clearTimeout(fpsTimer);fpsTimer=window.setTimeout(()=>{if(!dead){frameTimes=[];canvas.dataset.fps='idle';options.onFPS?.(null);}},500);
  }
  canvas.dataset.fps='idle';options.onFPS?.(null);
  const request=()=>{dirty=true;if(!frame&&!dead)frame=requestAnimationFrame(render);};
  let trafficSim:CityTraffic|null=null,trafficLast=0,trafficTimer=0;
  const trafficVisuals=new Map<string,{root:Group;art?:Object3D;release():void;dispose():void}>();
  function render(){frame=0;if(dead||!dirty)return;dirty=false;
    // Preview traffic must not starve terrain compilation: it only
    // animates once the current terrain revision is installed, and at a
    // throttled rate (the editor is not a 60 fps simulation surface).
    const trafficAnimating=!!trafficSim&&trafficSim.size>0&&terrainRevision===geometryVersion;
    if(trafficAnimating){
      const now=performance.now(),dt=trafficLast?Math.min(.12,(now-trafficLast)/1000):0;trafficLast=now;
      if(dt>0){trafficSim!.step(dt);syncTrafficVisuals();}
    }else trafficLast=0;
    const now=performance.now();let settled=false;for(const [id,g] of growing){const t=Math.min(1,Math.max(0,(now-g.start)/420));g.root.scale.y=g.scale*Math.max(.015,t*t*(3-2*t));if(t===1){growing.delete(id);settled=true;}}
    // Frozen editor daylight has no advancing simulation clock for timed
    // shadows; refresh once when growth settles at its permanent height.
    if(settled)viewport.invalidate();canvas.dataset.growing=String(growing.size);if(growing.size)request();
    try{scene.renderFrame();reportFPS();if(!canvas.dataset.coastalOcean)canvas.dataset.coastalOcean=String(scene.getSnapshot().water?.revised??false);updateSpawn();updateRoadHandles();}catch(error){options.onError(error);}
    if(trafficAnimating&&!trafficTimer)trafficTimer=window.setTimeout(()=>{trafficTimer=0;request();},100);
  }
  const resize=new ResizeObserver(request);resize.observe(host);
  const clamp=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,n));
  function updateCamera(){
    const d=camera.distance, target={x:camera.x,y:Math.max(doc.settings.waterLevel,cityGround(doc,camera).y),z:camera.z};
    const position={x:target.x+Math.sin(camera.yaw)*Math.cos(camera.pitch)*d,y:target.y+Math.sin(camera.pitch)*d,z:target.z+Math.cos(camera.yaw)*Math.cos(camera.pitch)*d};
    viewport.setCamera(position,target);canvas.dataset.camera=JSON.stringify(camera);request();
  }
  const detail=new Map<string,Handle>();
  let laneStats={lanes:0,foot:0,signals:0},laneRevision=-1,roadRevision=0,renderedRoads=0;
  function updateLaneStats(){if(laneRevision!==roadRevision){laneRevision=roadRevision;const edges=boundedRoads(doc.roadEdges,camera);const graph=cityLaneGraph({...doc,roadEdges:edges});laneStats={lanes:graph.lanes.length,foot:graph.foot.length,signals:graph.signals.size};}}
  let overview:Handle|undefined,roadArt:Handle|undefined,roadArtKey='',roadMeshDirty=true;
  let legacyPlantArt:Handle|undefined,legacyPlantRevision=-1,legacyPlantKey='';
  function refreshLegacyPlants(){
    if(doc.migratedFrom!==1||legacyPlantRevision===doc.revision)return;
    legacyPlantRevision=doc.revision;
    const plants=cityLegacyPlants(doc,catalog),key=JSON.stringify(plants);
    if(key===legacyPlantKey)return;
    legacyPlantKey=key;legacyPlantArt?.dispose();legacyPlantArt=undefined;
    if(plants.length)legacyPlantArt=scene.addIslandTile('city-legacy-plants',
      {positions:new Float32Array(),colors:new Float32Array(),waterDepth:0,collider:null},plants);
  }
  const half=doc.extent/2, level=doc.settings.waterLevel+.02;
  const boundary=new Line(new BufferGeometry().setAttribute('position',new Float32BufferAttribute([-half,level,-half,half,level,-half,half,level,half,-half,level,half,-half,level,-half],3)),new LineBasicMaterial({color:'#a9e3dd',transparent:true,opacity:.65}));
  viewport.mount(boundary);
  // The old one-metre world ring was barely visible at city scale. Anchor a
  // constant-screen-size flag to the actual spawn position on the terrain.
  // It is editor-only, non-pickable, and does not add a scene draw or collider.
  const spawnMarker=document.createElement('div');spawnMarker.className='city-editor__spawn-marker';
  spawnMarker.setAttribute('role','img');spawnMarker.setAttribute('aria-label','Player start point');
  spawnMarker.append(cityToolIcon('spawn'),document.createTextNode('START'));
  spawnMarker.hidden=true;host.append(spawnMarker);
  const poiMarkers=new Map<string,HTMLElement>();
  let poiMarkerPlacements=doc.placements.filter(p=>p.poi).slice(0,256);
  function updatePoiMarkers(){
    const active=new Set<string>(),shown:{x:number;y:number}[]=[];
    for(const p of poiMarkerPlacements){
      active.add(p.id);let marker=poiMarkers.get(p.id);
      if(!marker){marker=document.createElement('span');marker.className='city-editor__poi-marker';marker.setAttribute('role','img');host.append(marker);poiMarkers.set(p.id,marker);}
      marker.textContent=POI_NAMES[p.poi!];marker.setAttribute('aria-label','POI: '+POI_NAMES[p.poi!]);
      const projected=viewport.project({x:p.point.x,y:cityGround(doc,p.point).y+1.3,z:p.point.z});const crowded=projected&&shown.some(q=>Math.abs(q.x-projected.x)*canvas.clientWidth<105&&Math.abs(q.y-projected.y)*canvas.clientHeight<25);marker.hidden=!projected||!!crowded;
      if(projected&&!crowded){shown.push(projected);marker.style.left=(projected.x*100)+'%';marker.style.top=(projected.y*100)+'%';}
    }
    for(const [id,m] of poiMarkers)if(!active.has(id)){m.remove();poiMarkers.delete(id);}
  }
  function updateSpawn(){
    updatePoiMarkers();
    const spawn=doc.spawn;
    const projected=spawn?viewport.project({x:spawn.x,y:cityGround(doc,spawn).y+.13,z:spawn.z}):null;
    spawnMarker.hidden=!projected;
    if(projected){spawnMarker.style.left=(projected.x*100)+'%';spawnMarker.style.top=(projected.y*100)+'%';}
    canvas.dataset.spawn=spawn?JSON.stringify(spawn):'';
  }
  updateSpawn();
  let handles:RoadHandle[]=[];
  const handleMarkers=new Map<string,HTMLElement>();
  function updateRoadHandles(){
    for(const h of handles){
      const marker=handleMarkers.get(h.id)!;
      const edge=doc.roadEdges.find(e=>e.id===h.edgeId),r=edge&&roadRoute(edge);
      const y=r?roadDeckY(doc,r,project(r.points,h.point)?.s??0,h.point):cityGround(doc,h.point).y+.075;
      const p=viewport.project({x:h.point.x,y:y+.2,z:h.point.z});
      marker.hidden=!p;if(p){marker.style.left=(p.x*100)+'%';marker.style.top=(p.y*100)+'%';}
    }
  }
  function showRoadHandles(next:RoadHandle[]){
    handles=next;
    for(const [id,marker] of handleMarkers)if(!next.some(h=>h.id===id)){marker.remove();handleMarkers.delete(id);}
    for(const h of next)if(!handleMarkers.has(h.id)){
      const m=document.createElement('span');m.className='city-editor__road-handle'+(h.nodeId?' city-editor__road-handle--junction':'');
      m.dataset.roadHandle=h.id;m.setAttribute('aria-label',h.nodeId?'Junction handle':'Bend handle');
      m.title=h.nodeId?'Drag connected junction':'Drag road bend';host.append(m);handleMarkers.set(h.id,m);
    }
    updateRoadHandles();request();
  }
  function roadHandleAt(x:number,y:number){
    let best:RoadHandle|null=null,d=15;
    for(const h of handles){
      const m=handleMarkers.get(h.id)!;if(m.hidden)continue;const box=m.getBoundingClientRect(),dist=Math.hypot(x-box.x-box.width/2,y-box.y-box.height/2);
      if(dist<d){best=h;d=dist;}
    }
    return best;
  }
  const water=scene.addIslandTile('city-water',cityWater(doc));
  let requestedKeys='',overviewKey='',terrainRevision=-1,geometryVersion=0,overviewDirty=true;
  let coastSurfaces=new Map(doc.tiles.map(t=>[t.tx+':'+t.tz,t.surfaces]));
  canvas.dataset.terrainReady='false';
  const invalid=new Set<string>();
  let readyKeys=new Set<string>();
  const onProgress=()=>{if(dead)return;canvas.dataset.tiles=String(detail.size);canvas.dataset.assets=String([...objects.values()].filter(o=>o.art).length);options.onProgress();request();};
  artChanged=onProgress;
  function boundedRoads(edges:readonly RoadEdge[],target:Point){
    const candidates=edges.filter(roadSupported).map(e=>({e,r:roadRoute(e)!})).filter(({r})=>r.points.length<=4096)
      .map(({e,r})=>({e,r,d:project(r.points,target)?.d??Infinity})).sort((a,b)=>a.d-b.d);
    const out:RoadEdge[]=[];let metres=0,points=0;
    for(const {e,r} of candidates){if(out.length>=(doc.originalSource?256:128)||metres+r.total>16000||points+r.points.length>4096)continue;out.push(e);metres+=r.total;points+=r.points.length;}
    return out;
  }
  async function refreshTerrain(){
    terrainQueued=true;
    if(terrainBusy||dead)return;
    terrainBusy=true;
    try {
      while(terrainQueued&&!dead){
        terrainQueued=false;
        const token=++terrainGeneration, version=geometryVersion, current={...doc,tiles:[...doc.tiles]}, keys=detailTileKeys(current,camera), key=keys.join(',');
        if(key===requestedKeys&&terrainRevision===version)continue;
        requestedKeys=key;
        const keep=new Set(keys);
        // Keep old detail while the matching revision is compiling.
        const needed=keys.filter(k=>!detail.has(k)||invalid.has(k));
        const chunks=needed.length?await compiler.compile(current,needed):[];
        if(dead||token!==terrainGeneration||version!==geometryVersion)continue;
        const installed=new Set(chunks);
        const nextCoast=new Map(current.tiles.map(t=>[t.tx+':'+t.tz,t.surfaces]));
        const coastChanged=nextCoast.size!==coastSurfaces.size||[...nextCoast].some(([k,v])=>{const before=coastSurfaces.get(k);return !before||before.length!==v.length||before.some((n,i)=>n!==v[i]);});
        if(coastChanged){scene.setRasterCoast(buildCityCoast(current));canvas.dataset.coastUpdates=String(Number(canvas.dataset.coastUpdates)+1);}
        coastSurfaces=nextCoast;
        for(const [k,h] of detail)if(!keep.has(k)){h.dispose();detail.delete(k);}
        for(const k of keys){
          const chunk=compiler.get(k);
          if(!installed.has(k)||!chunk||chunk.revision!==current.revision)continue;
          detail.get(k)?.dispose();
          const lot=lotDressing.tiles.get(k),surface=appendLotMesh(cityChunkSurface(chunk),cityLotTileMesh(current,chunk,lot));
          detail.set(k,scene.addIslandTile('city-'+k,surface,lot?.plants));invalid.delete(k);
        }
        readyKeys=new Set(detail.keys());
        const nextOverview=readyKeys.size+':'+key;
        if(overviewDirty||nextOverview!==overviewKey){
          overview?.dispose();overview=scene.addIslandTile('city-overview',cityOverview(current,readyKeys,current.originalSource?2:4));overviewKey=nextOverview;overviewDirty=false;
        }
        // Reuse road art when a landscape edit is outside its dirty tiles
        // or a camera move keeps the same road selection.
        const roads=boundedRoads(current.roadEdges,camera);
        const nextRoadKey=JSON.stringify(roads);
        if(roadMeshDirty||nextRoadKey!==roadArtKey){
          roadArt?.dispose();roadArt=undefined;renderedRoads=roads.length;
          if(roads.length){const joined=joinedRoadView({...current,roadEdges:roads});
            roadArt=scene.addIslandTile('city-roads',buildCityRoadMesh(joined));}
          roadArtKey=nextRoadKey;roadMeshDirty=false;
        }
        refreshLegacyPlants();
        terrainRevision=version;canvas.dataset.terrainReady='true';refreshCollisionShapes();onProgress();
      }
    }catch(error){if(!dead)options.onError(error);}
    finally{terrainBusy=false;}
  }
  // The actual registered source is shared across visible instances/ghost;
  // no source survives after its last reference (or a scene teardown).
  type Source={loader:ReturnType<typeof createSharedPropArt>;refs:number};
  const sources=new Map<string,Source>();
  function borrow(id:string){
    const source=sources.get(id)??{loader:createSharedPropArt(options.assets),refs:0};
    source.refs++;sources.set(id,source);
    let freed=false;
    return {load:()=>source.loader.clone(id),release(){if(freed)return;freed=true;
      if(--source.refs===0){source.loader.dispose();sources.delete(id);}
    }};
  }
  function modelFor(id:string){
    const legacy=(legacyModels as Record<string,{id:string;scale:readonly[number,number,number];label:string}>)[id];
    if(legacy)return {id:legacy.id,scale:legacy.scale,origin:[0,0,0] as const,label:legacy.label};
    const entry=catalog.get(id);
    if(!entry||entry.source.kind!=='model')return null;
    return {id:entry.source.modelId,scale:[1,1,1] as const,origin:entry.origin,label:entry.label};
  }
  const growing=new Map<string,{root:Group;start:number;scale:number}>();
  let growthQueue=new Map<string,number>(),growthExpires=0;
  function animateGrowth(ids:readonly string[]){
    if(window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    growthQueue=new Map(ids.map((id,i)=>[id,Math.min(600,i*60)]));growthExpires=performance.now()+8000;
  }
  const objects=new Map<string,{placement:Placement;root:Group;art?:Object3D;release():void;dispose():void}>();
  let skipped=0,failed=0,selection:string|null=null,box:BoxHelper|undefined,hoverBox:BoxHelper|undefined,hovered:string|null=null;
  function setSelection(id:string|null){
    selection=id;box?.removeFromParent();box?.geometry.dispose();box?.material.dispose();box=undefined;
    const root=id?objects.get(id)?.root:undefined;
    if(root&&objects.get(id!)?.art){box=new BoxHelper(root,0xffdc82);viewport.mount(box);}
    request();
  }
  function setHover(id:string|null){
    if(id===hovered)return;
    hovered=id;hoverBox?.removeFromParent();hoverBox?.geometry.dispose();hoverBox?.material.dispose();hoverBox=undefined;
    const item=id&&id!==selection?objects.get(id):undefined;
    if(item?.art){hoverBox=new BoxHelper(item.root,0x8de2d2);viewport.mount(hoverBox);}
    canvas.style.cursor=id?'pointer':'crosshair';request();
  }
  function pose(p:Placement,root:Group){
    const ground=cityGround(doc,p.point);
    const entry=catalog.get(p.assetId);
    const draft=ground.surface==='water'&&entry?Math.min(.4,entry.dimensions[1]*.16):0;
    root.position.set(p.point.x,p.authored?.baseY??(ground.y-draft+(p.role==='road-fixture'?.195:.025)),p.point.z);
    root.rotation.y=p.yaw;const [sx,sy,sz]=p.authored?.axisScale??[1,1,1];root.scale.set(p.scale*sx,growing.has(p.id)?root.scale.y:p.scale*sy,p.scale*sz);
  }
  function attach(id:string,root:Group,definition:NonNullable<ReturnType<typeof modelFor>>,art:Object3D){
    art.position.set(-definition.origin[0]*definition.scale[0],-definition.origin[1]*definition.scale[1],-definition.origin[2]*definition.scale[2]);
    art.scale.set(definition.scale[0],definition.scale[1],definition.scale[2]);
    art.traverse(o=>{const mesh=o as Mesh;if(mesh.isMesh){mesh.frustumCulled=true;mesh.userData.cityPlacement=id;
      // The reviewed airport hangar triangle export has inward-facing roof
      // and wall faces. Its detached editor GLB must show both sides.
      if(definition.id==='procedural-airport-hangar')for(const material of Array.isArray(mesh.material)?mesh.material:[mesh.material])if(material.side!==DoubleSide){material.side=DoubleSide;material.needsUpdate=true;}}});
    root.add(art);viewport.mount(root);
  }
  let assetTimer=0,objectResidencyKey='',residentObjectIds:string[]=[];
  function refreshObjects(){
    const visibleSources=new Set<string>();
    const wide=!!doc.originalSource&&camera.distance>500;
    const sourceLimit=doc.originalSource?64:24,objectLimit=doc.originalSource?256:128;
    const near=doc.placements.map(p=>{
      let d=Math.hypot(p.point.x-camera.x,p.point.z-camera.z);
      if(doc.originalSource){
        const e=catalog.get(p.assetId),structural=!!p.authored?.detail||!!p.authored?.facade||e?.category==='buildings';
        const height=e?.dimensions[1]??(p.authored?.facade?4:0);
        // Wide views prefer actual buildings/landmarks distributed across
        // both islands rather than exhausting the cap on central bushes.
        if(wide&&structural)d=d*.16-180-Math.min(60,height)*2;
        else if(structural)d-=80;
      }
      return {p,d};
    })
      .filter(({p})=>!!p.authored?.facade||!!p.authored?.detail||modelFor(p.assetId)!==null).sort((a,b)=>a.d-b.d||a.p.id.localeCompare(b.p.id)).filter(({p})=>{const id=p.authored?.detail?'authored-details':p.authored?.facade?'authored-facades':modelFor(p.assetId)!.id;if(!visibleSources.has(id)&&visibleSources.size>=sourceLimit)return false;visibleSources.add(id);return true;}).slice(0,objectLimit);
    const key=doc.revision+':'+near.map(({p})=>p.id).sort().join(',');
    if(key===objectResidencyKey)return;
    objectResidencyKey=key;residentObjectIds=near.map(({p})=>p.id);const current=++generation;
    canvas.dataset.assetBudget=String(near.length);
    skipped=doc.placements.length-near.length;failed=0;
    const wanted=new Map(near.map(({p})=>[p.id,p]));
    for(const [id,item] of objects){
      const p=wanted.get(id);
      // Moving/rotating an existing ordinary GLB only changes its pose.
      // Keep the actual loaded model and its source lease instead of flashing
      // an unloaded object while a new clone is prepared.
      const prior=item.placement;
      const sameSource=p&&p.assetId===prior.assetId&&JSON.stringify(p.authored)===JSON.stringify(prior.authored);
      if(!p||!sameSource){growing.delete(id);growthQueue.delete(id);item.dispose();objects.delete(id);if(hovered===id)setHover(null);}
      else {item.placement=p;pose(p,item.root);if(selection===id)box?.update();}
    }
    viewport.invalidate();refreshCollisionShapes();
    const add=near.filter(({p})=>!objects.has(p.id));
    // At most four model parses in flight for this camera generation.
    void (async()=>{
      for(let i=0;i<add.length;i+=4){
        if(dead||current!==generation)break;
        await Promise.all(add.slice(i,i+4).map(async({p})=>{
          if(p.authored?.facade||p.authored?.detail){
            const root=new Group(),data=p.authored.detail?originalDetailMesh(p,false):facadeMesh(p,false),geometry=new BufferGeometry();
            geometry.setAttribute('position',new Float32BufferAttribute(data.positions,3));
            geometry.setAttribute('color',new Float32BufferAttribute(data.colors,3));geometry.computeVertexNormals();
            const material=new MeshStandardMaterial({vertexColors:true,roughness:.9,side:DoubleSide});
            const art=new Mesh(geometry,material);art.castShadow=true;art.receiveShadow=true;art.userData.cityPlacement=p.id;
            root.add(art);pose(p,root);viewport.mount(root);
            objects.set(p.id,{placement:p,root,art,release(){},dispose(){root.removeFromParent();geometry.dispose();material.dispose();}});
            onProgress();return;
          }
          const definition=modelFor(p.assetId)!;
          const root=new Group(),lease=borrow(definition.id);
          const item:{placement:Placement;root:Group;art?:Object3D;release():void;dispose():void}={
            placement:p,root,release:lease.release,dispose(){if(item.art)disposeClone(item.art);root.removeFromParent();lease.release();},
          };
          objects.set(p.id,item);pose(p,root);
          const art=await lease.load();
          if(dead||objects.get(p.id)!==item){if(art)disposeClone(art);return;}
          if(!art){item.dispose();objects.delete(p.id);failed++;onProgress();return;}
          if(p.authored?.trim)art.traverse(o=>{const mesh=o as Mesh;if(mesh.isMesh){mesh.geometry=mesh.geometry.clone();trimFaces(mesh.geometry,p.authored!.trim);mesh.userData.cityOwnedGeometry=true;}});
          item.art=art;attach(p.id,root,definition,art);const delay=growthQueue.get(p.id);growthQueue.delete(p.id);if(delay!==undefined&&performance.now()<growthExpires){root.scale.y=.015*p.scale;growing.set(p.id,{root,start:performance.now()+delay,scale:p.scale});request();}if(selection===p.id)setSelection(selection);onProgress();
        }));
      }
      onProgress();
    })();
  }
  const TRAFFIC_MODELS=['family-minivan-924de0','suburban-pickup-truck-d15ea2','boxy-delivery-van-a3ceae'];
  function syncTrafficVisuals(){
    const snapshot=trafficSim?.snapshot()??[];
    const wanted=new Set(snapshot.map(car=>car.id));
    for(const [id,item] of trafficVisuals)if(!wanted.has(id)){item.dispose();trafficVisuals.delete(id);}
    for(const [index,car] of snapshot.entries()){
      let item=trafficVisuals.get(car.id);
      if(!item){
        const modelId=TRAFFIC_MODELS[index%TRAFFIC_MODELS.length]!;
        const definition=modelFor(modelId);if(!definition)continue;
        const root=new Group(),lease=borrow(definition.id);
        item={root,release:lease.release,dispose(){if(item!.art)disposeClone(item!.art);root.removeFromParent();lease.release();}};
        trafficVisuals.set(car.id,item);
        void lease.load().then(art=>{
          if(!art||trafficVisuals.get(car.id)!==item){if(art)disposeClone(art);return;}
          item!.art=art;attach(car.id,root,definition,art);art.traverse(o=>{const mesh=o as Mesh;if(mesh.isMesh)delete mesh.userData.cityPlacement;});
          root.scale.setScalar(.84);onProgress();
        });
      }
      item.root.position.set(car.x,car.y+.02,car.z);item.root.rotation.y=car.yaw;
      if(item.art)item.root.scale.setScalar(.84);
    }
    canvas.dataset.trafficCars=String(snapshot.length);
    canvas.dataset.traffic=trafficSim?'on':'off';
  }
  function setTraffic(enabled:boolean){
    if(enabled&&!trafficSim&&!dead){
      trafficSim=createCityTraffic(doc);trafficLast=0;syncTrafficVisuals();request();
    }else if(!enabled&&trafficSim){
      trafficSim.dispose();trafficSim=null;trafficLast=0;syncTrafficVisuals();request();
    }
    canvas.dataset.traffic=trafficSim?'on':'off';
    canvas.dataset.trafficCars=String(trafficSim?.size??0);
  }
  function updateDocument(next:CityDocument,geometryChanged=true,keys?:readonly string[],infrastructureChanged=true){
    doc=next;poiMarkerPlacements=doc.placements.filter(p=>p.poi).slice(0,256);if(infrastructureChanged)roadRevision++;
    const spawnKey=JSON.stringify(doc.spawn);
    if(geometryChanged||dressingSpawn!==spawnKey){
      dressingSpawn=spawnKey;const prior=lotDressing;lotDressing=createCityLotDressing(doc,catalog,prior,keys);lotStats();
      const changed=[...new Set([...prior.tiles.keys(),...lotDressing.tiles.keys()])].filter(k=>prior.tiles.get(k)?.signature!==lotDressing.tiles.get(k)?.signature);
      if(changed.length){if(!geometryChanged)keys=changed;else if(keys)keys=[...new Set([...keys,...changed])];geometryChanged=true;}
    }
    if(geometryChanged){
      const roadTiles=new Set(infrastructureChanged?transactionTiles(doc,doc.roadEdges.map(e=>({kind:'roadEdge',id:e.id,value:e}))):[]);
      if(infrastructureChanged&&(doc.migratedFrom===1||!keys||keys.some(k=>roadTiles.has(k))))roadMeshDirty=true;
      canvas.dataset.terrainReady='false';if(!keys||keys.some(k=>!detail.has(k)))overviewDirty=true;geometryVersion++;for(const k of keys?expandDirty(doc,keys):detail.keys())invalid.add(k);void refreshTerrain();}
    refreshObjects();refreshLegacyPlants();updateSpawn();refreshZoneOverlay();updateCamera();
    if(trafficSim){trafficSim.updateDocument(doc);syncTrafficVisuals();request();}
  }
  let collisionEnabled=false,collisionLines:LineSegments|undefined,collisionKey='';
  function clearCollisionShapes(){
    collisionLines?.removeFromParent();collisionLines?.geometry.dispose();(collisionLines?.material as LineBasicMaterial|undefined)?.dispose();
    collisionLines=undefined;collisionKey='';canvas.dataset.collisionShapes='0';
  }
  function refreshCollisionShapes(){
    if(!collisionEnabled||dead)return;
    const ids=[...residentObjectIds].sort(),key=doc.revision+':'+ids.join(',')+':'+[...detail.keys()].sort().join(',');
    if(key===collisionKey)return;
    clearCollisionShapes();collisionKey=key;
    const visible=new Set(ids),cars=new Set(cityPlayPlacements(doc,catalog,camera).filter(({p})=>playPlacementKind(catalog,p)==='drivable').slice(0,16).map(({p})=>p.id));
    const meshes=doc.placements.filter(p=>visible.has(p.id)).map(p=>cityPlacementCollider(doc,catalog,p,cars.has(p.id)));
    const mesh=combineCityColliders(meshes),positions:number[]=[];
    if(mesh){
      const input=new BufferGeometry();input.setAttribute('position',new BufferAttribute(mesh.vertices,3));input.setIndex(new BufferAttribute(mesh.indices,1));
      const edges=new EdgesGeometry(input,1),p=edges.getAttribute('position');
      for(let i=0;i<p.count;i++)positions.push(p.getX(i),p.getY(i),p.getZ(i));edges.dispose();input.dispose();
    }
    const plants=[...cityLegacyPlants(doc,catalog),...[...detail.keys()].flatMap(k=>lotDressing.tiles.get(k)?.plants??[])];
    const trunks=plants.flatMap(getPlantTrunks);
    for(const {position:p,radius:r,halfHeight:h} of trunks){
      for(let i=0;i<12;i++){
        const a=i*Math.PI/6,b=(i+1)*Math.PI/6,x=p.x+Math.cos(a)*r,z=p.z+Math.sin(a)*r,X=p.x+Math.cos(b)*r,Z=p.z+Math.sin(b)*r;
        positions.push(x,p.y-h,z,X,p.y-h,Z,x,p.y+h,z,X,p.y+h,Z,x,p.y-h,z,x,p.y+h,z);
      }
    }
    if(positions.length){
      collisionLines=new LineSegments(new BufferGeometry().setAttribute('position',new Float32BufferAttribute(positions,3)),new LineBasicMaterial({color:'#bdfd73',depthTest:false,depthWrite:false,transparent:true,opacity:.8}));
      collisionLines.raycast=()=>{};collisionLines.renderOrder=8;viewport.mount(collisionLines);
    }
    canvas.dataset.collisionShapes=String(meshes.filter(Boolean).length+trunks.length);
    request();
  }
  function setCollisionBoxes(enabled:boolean){
    collisionEnabled=enabled;canvas.dataset.collisionBoxes=String(enabled);
    scene.setDebugVisibility({collisions:enabled,hitboxes:false});
    if(enabled)refreshCollisionShapes();else clearCollisionShapes();request();
  }
  function scheduleDetail(){
    if(!assetTimer)assetTimer=window.setTimeout(()=>{assetTimer=0;if(!dead){void refreshTerrain();refreshObjects();}},150);
  }
  function orbit(dx:number,dy:number){camera.yaw+=dx*.008;camera.pitch=clamp(camera.pitch+dy*.007,.23,Math.PI/2-.002);updateCamera();}
  function pan(dx:number,dy:number){
    const span=camera.distance*Math.tan(24*Math.PI/180)*2/Math.max(1,host.clientHeight),c=Math.cos(camera.yaw),s=Math.sin(camera.yaw);
    camera.x=clamp(camera.x+(-dx*c-dy*s)*span,-doc.extent/2,doc.extent/2);
    camera.z=clamp(camera.z+(dx*s-dy*c)*span,-doc.extent/2,doc.extent/2);updateCamera();scheduleDetail();
  }
  function zoom(delta:number){camera.distance=clamp(camera.distance*Math.exp(delta*.0015),12,doc.extent*1.7);updateCamera();scheduleDetail();}
  let ghostToken=0,ghost: {root:Group;art?:Object3D;release():void;material:MeshBasicMaterial;dispose():void}|undefined;
  let ghostId:string|null=null,ghostAxis:readonly number[]=[1,1,1];
  function clearGhost(){ghostToken++;ghost?.dispose();ghost=undefined;ghostId=null;request();}
  async function preview(id:string|null,source?:Placement){
    clearGhost();ghostAxis=source?.authored?.axisScale??[1,1,1];if(!id)return;
    if(source?.authored?.facade){
      const root=new Group(),g=new BufferGeometry(),data=facadeMesh(source,false);
      g.setAttribute('position',new Float32BufferAttribute(data.positions,3));g.computeVertexNormals();
      const material=new MeshBasicMaterial({color:'#69e2b2',transparent:true,opacity:.46,depthWrite:false,side:DoubleSide});
      const art=new Mesh(g,material);root.add(art);root.visible=false;ghostId=id;viewport.mount(root);
      ghost={root,art,material,release(){},dispose(){root.removeFromParent();g.dispose();material.dispose();}};
      onProgress();return;
    }
    const definition=modelFor(id);if(!definition)return;
    const mine=ghostToken,lease=borrow(definition.id),root=new Group(),material=new MeshBasicMaterial({color:'#69e2b2',transparent:true,opacity:.46,depthWrite:false});
    root.visible=false;ghostId=id;
    const candidate={root,material,release:lease.release,dispose(){if(candidate.art)disposeClone(candidate.art);root.removeFromParent();material.dispose();lease.release();}} as NonNullable<typeof ghost>;
    ghost=candidate;
    const art=await lease.load();
    if(dead||mine!==ghostToken){if(art)disposeClone(art);return;}
    if(!art){clearGhost();failed++;onProgress();return;}
    candidate.art=art;
    art.traverse(o=>{const mesh=o as Mesh;if(mesh.isMesh){mesh.material=material;mesh.castShadow=false;mesh.receiveShadow=false;}});
    attach('ghost',root,definition,art);
    art.traverse(o=>{const mesh=o as Mesh;if(mesh.isMesh)delete mesh.userData.cityPlacement;});
    onProgress();
  }
  function showGhost(point:Point|null,yaw:number,valid:boolean,scale=1){
    if(!ghost)return;
    ghost.root.visible=!!point;
    if(point){const ground=cityGround(doc,point);const entry=ghostId?catalog.get(ghostId):undefined;
      const draft=ground.surface==='water'&&entry?Math.min(.4,entry.dimensions[1]*.16):0;
      ghost.root.position.set(point.x,ground.y-draft+.04,point.z);ghost.root.rotation.y=yaw;ghost.root.scale.set(scale*ghostAxis[0]!,scale*ghostAxis[1]!,scale*ghostAxis[2]!);}
    ghost.material.color.set(valid?new Color('#73ead0'):new Color('#ff7777'));request();
  }
  const brushRing=new Line(new BufferGeometry(),new LineBasicMaterial({color:'#b1f5df',depthTest:false,transparent:true,opacity:.94}));
  brushRing.visible=false;brushRing.renderOrder=10;viewport.mount(brushRing);
  const strokeMaterial=new MeshBasicMaterial({color:'#7ce7bf',wireframe:true,transparent:true,opacity:.8,depthTest:false,depthWrite:false});
  const strokeMesh=new Mesh(new BufferGeometry(),strokeMaterial);
  strokeMesh.visible=false;strokeMesh.renderOrder=9;viewport.mount(strokeMesh);
  const guideLine=new Line(new BufferGeometry(),new LineBasicMaterial({color:'#ffe6a1',depthTest:false,transparent:true,opacity:.95}));
  guideLine.visible=false;guideLine.renderOrder=10;viewport.mount(guideLine);
  function showGuideLine(a:Point|null,b:Point|null){
    guideLine.visible=!!a&&!!b;guideLine.geometry.dispose();guideLine.geometry=new BufferGeometry();
    if(a&&b)guideLine.geometry.setAttribute('position',new Float32BufferAttribute(
      [a.x,cityGround(doc,a).y+.25,a.z,b.x,cityGround(doc,b).y+.25,b.z],3));
    request();
  }
  function showBrush(point:Point|null,radius:number,blocked=false){
    brushRing.visible=!!point;brushRing.material.color.set(blocked?'#ff8377':'#b1f5df');
    if(point){
      const ps:number[]=[];
      for(let i=0;i<=64;i++){
        const angle=i*Math.PI*2/64,x=point.x+Math.cos(angle)*radius,z=point.z+Math.sin(angle)*radius;
        ps.push(x,cityGround(doc,{x,z}).y+.13,z);
      }
      brushRing.geometry.dispose();brushRing.geometry=new BufferGeometry().setAttribute('position',new Float32BufferAttribute(ps,3));
    }
    request();
  }
  function showStroke(preview:BrushPreview|null){
    strokeMesh.visible=!!preview?.positions.length;
    strokeMesh.geometry.dispose();strokeMesh.geometry=new BufferGeometry();
    if(preview)strokeMesh.geometry.setAttribute('position',new Float32BufferAttribute(preview.positions,3));
    strokeMaterial.color.set(preview?.blocked?'#ff8377':'#7ce7bf');request();
  }
  const roadPreviewMaterial=new MeshBasicMaterial({color:'#7ce7bf',transparent:true,opacity:.5,depthWrite:false,depthTest:false});
  const roadPreview=new Mesh(new BufferGeometry(),roadPreviewMaterial);roadPreview.visible=false;roadPreview.renderOrder=8;viewport.mount(roadPreview);
  function showRoadNetworkPreview(edges:RoadEdge[],valid:boolean){
    roadPreview.visible=edges.length>0;roadPreview.geometry.dispose();roadPreview.geometry=new BufferGeometry();
    if(edges.length){
      const nodes=new Map(doc.roadNodes.map(n=>[n.id,n]));
      for(const e of edges){const r=roadRoute(e);if(!r)continue;nodes.set(e.from,{id:e.from,point:r.points[0]!,grade:0});nodes.set(e.to,{id:e.to,point:r.points.at(-1)!,grade:0});}
      const mesh=buildCityRoadMesh({...doc,roadNodes:[...nodes.values()]},edges,{preview:true});
      roadPreview.geometry.setAttribute('position',new Float32BufferAttribute(mesh.positions,3));
    }
    roadPreviewMaterial.color.set(valid?'#7ce7bf':'#ff716c');request();
  }
  function showRoadPreview(paths:Point[][],profileId:string,valid:boolean){
    roadPreview.visible=paths.some(points=>points.length>1);roadPreview.geometry.dispose();roadPreview.geometry=new BufferGeometry();
    const p=roadProfile(profileId);
    if(p&&roadPreview.visible){
      const edges:RoadEdge[]=paths.filter(points=>points.length>1).map((points,i)=>({id:'preview-'+i,from:'preview-a-'+i,to:'preview-b-'+i,profile:p.id,points,grade:p.bridge?1:0,geometry:'polyline',
        ...(p.bridge?{deckHeight:Math.max(cityGround(doc,points[0]!).y,cityGround(doc,points.at(-1)!).y,doc.settings.waterLevel+4.5)+.1}:{})}));
      const mesh=buildCityRoadMesh(doc,edges,{preview:true});
      roadPreview.geometry.setAttribute('position',new Float32BufferAttribute(mesh.positions,3));
    }
    roadPreviewMaterial.color.set(valid?'#7ce7bf':'#ff716c');request();
  }
  // The colored overlay is purely editor presentation, never a collider or
  // substitute for a real building. Combine all parcels into two draw calls.
  let zoneVisible=false,zoneDraft:ZonePreview[]=[],zoneSelected:string|null=null;
  const zoneMaterial=new MeshBasicMaterial({vertexColors:true,transparent:true,opacity:.46,depthWrite:false,side:DoubleSide});
  const zoneMesh=new Mesh(new BufferGeometry(),zoneMaterial);zoneMesh.visible=false;zoneMesh.renderOrder=5;viewport.mount(zoneMesh);
  const zoneLineMaterial=new LineBasicMaterial({vertexColors:true,transparent:true,opacity:.92,depthWrite:false});
  const zoneLines=new LineSegments(new BufferGeometry(),zoneLineMaterial);zoneLines.visible=false;zoneLines.renderOrder=6;viewport.mount(zoneLines);
  function refreshZoneOverlay(){
    const shapes:ZonePreview[]=zoneVisible?doc.parcels.slice(0,512).flatMap(p=>{
      const z=doc.zones.find(z=>z.id===p.zoneId);
      if(!z||z.kind==='vegetation')return [];
      return [{points:p.points,color:p.id===zoneSelected?'#ffe9a1':p.pinned?'#f6ead0':ZONE_COLORS[z.kind as BuildingZone],invalid:!p.placementId}];
    }):[];
    const groundAt=createCityGroundSampler(doc),preview=[...shapes,...zoneDraft],pos:number[]=[],colors:number[]=[],lines:number[]=[],lineColors:number[]=[];
    for(const shape of preview){
      const ps=shape.points;if(ps.length<3)continue;
      const color=new Color(shape.invalid?'#ff8b79':shape.color);
      const vertex=(p:Point,lift:number)=>[p.x,groundAt(p).y+lift,p.z];
      const faces=ShapeUtils.triangulateShape(ps.map(p=>new Vector2(p.x,p.z)),[]);
      for(const face of faces)for(const i of face){pos.push(...vertex(ps[i]!,.14));colors.push(color.r,color.g,color.b);}
      for(let i=0;i<ps.length;i++){
        lines.push(...vertex(ps[i]!,.20),...vertex(ps[(i+1)%ps.length]!,.20));
        lineColors.push(color.r,color.g,color.b,color.r,color.g,color.b);
      }
    }
    const replace=(mesh:Mesh|LineSegments,positions:number[],rgb:number[])=>{mesh.geometry.dispose();mesh.geometry=new BufferGeometry().setAttribute('position',new Float32BufferAttribute(positions,3)).setAttribute('color',new Float32BufferAttribute(rgb,3));mesh.visible=positions.length>0;};
    replace(zoneMesh,pos,colors);replace(zoneLines,lines,lineColors);canvas.dataset.zoneOverlay=zoneVisible?'true':'false';request();
  }
  function showZoning(visible:boolean,draft:ZonePreview[]=[],selected:string|null=null){zoneVisible=visible;zoneDraft=draft;zoneSelected=selected;refreshZoneOverlay();}
  function roadAt(x:number,y:number){
    const hit=viewport.pick(x,y);if(!hit)return null;let best:{edge:RoadEdge;distance:number}|null=null;
    for(const edge of doc.roadEdges){
      const r=roadRoute(edge);if(!r)continue;const p=project(r.points,hit.point);if(!p||p.d>roadHalf(r.profile)+2)continue;
      const d=p.d+Math.abs(roadDeckY(doc,r,p.s,p.point)-hit.point.y)*3;
      if(!best||d<best.distance)best={edge,distance:d};
    }
    return best?.edge??null;
  }
  function terrainFootprint(p:Placement):Footprint|null{
    const definition=modelFor(p.assetId);
    if(p.authored?.detail){const [minX,maxX,minZ,maxZ]=p.authored.detail.bounds;return {minX,maxX,minZ,maxZ};}
    if(p.authored?.facade){const f=p.authored.facade;return {minX:-f.width/2,maxX:f.width/2,minZ:-f.depth/2,maxZ:f.depth/2};}
    const f=catalog.get(definition?.id??p.assetId)?.footprint;
    if(!f)return null;
    const [sx,,sz]=(p.authored?.axisScale??definition?.scale??[1,1,1]).map(v=>v) as [number,number,number];
    // For migrated legacy assets, preserve at least the sandbox collider
    // footprint, even if its visual model is smaller.
    const legacy=PROP_SIZES[p.assetId.slice(7) as keyof typeof PROP_SIZES];
    return {minX:Math.min(f.minX*sx,legacy?-legacy[0]/2:Infinity),maxX:Math.max(f.maxX*sx,legacy?legacy[0]/2:-Infinity),
      minZ:Math.min(f.minZ*sz,legacy?-legacy[2]/2:Infinity),maxZ:Math.max(f.maxZ*sz,legacy?legacy[2]/2:-Infinity)};
  }
  function pickTerrain(x:number,y:number){
    const hit=viewport.pick(x,y);
    return hit?{x:hit.point.x,z:hit.point.z}:null;
  }
  function pick(x:number,y:number){
    const ground=viewport.pick(x,y);
    const object=viewport.pick(x,y,[...objects.values()].filter(o=>o.art).map(o=>o.root));
    let id=object&&(!ground||object.distance<=ground.distance+.03)?String(object.object.userData.cityPlacement):null;
    if(!id&&ground){
      // Unloaded/far placements stay selectable by their footprint.
      const point={x:ground.point.x,z:ground.point.z};
      let best=Infinity;
      for(const p of doc.placements){
        if(p.authored?.detail)continue; // select exact visible triangles, not a site's broad bounding box
        const corners=footprintCorners(catalog,p);
        const inside=corners.every((corner,i)=>{
          const next=corners[(i+1)%4]!;
          return (next.x-corner.x)*(point.z-corner.z)-(next.z-corner.z)*(point.x-corner.x)>=-.01;
        })||corners.every((corner,i)=>{
          const next=corners[(i+1)%4]!;
          return (next.x-corner.x)*(point.z-corner.z)-(next.z-corner.z)*(point.x-corner.x)<=.01;
        });
        const d=Math.hypot(p.point.x-point.x,p.point.z-point.z);
        if(inside&&d<best){best=d;id=p.id;}
      }
    }
    return {point:ground?{x:ground.point.x,z:ground.point.z}:null,id};
  }
  function placementCheck(candidate:ObjectCandidate,ignoreId?:string){
    if(doc.placements.length>32768||doc.roadEdges.length>(doc.originalSource?256:128)||doc.roadEdges.some(e=>!roadSupported(e)))
      return {ok:false,errors:['City exceeds the current editing budget.'],warnings:[] as string[]};
    return validatePlacement(doc,catalog,candidate,ignoreId);
  }
  function canPlace(id:string,p:Point,yaw:number,scale=1,role='static'){
    return placementCheck({assetId:id,point:p,yaw,scale,role}).ok;
  }
  const assets=[
    ...STARTER_ASSETS.filter(id=>id.startsWith('legacy:')).map(id=>({id,label:labelFor(id)!})),
    ...catalog.entries.map(entry=>({id:entry.id,label:entry.label})),
  ];
  updateCamera();void refreshTerrain();refreshObjects();
  return {canvas,backend:scene.backend,assets,catalog,label:(id:string)=>objectLabel(catalog,id),updateDocument,orbit,pan,zoom,setCollisionBoxes,
    top(){camera.pitch=Math.PI/2-.002;camera.yaw=0;updateCamera();},
    overview(){camera.x=0;camera.z=0;
      const aspect=Math.max(.5,host.clientWidth/Math.max(1,host.clientHeight));
      camera.distance=doc.originalSource?.scope==='both-islands'?Math.max(825/(2*Math.tan(24*Math.PI/180)),1900/(2*Math.tan(24*Math.PI/180)*aspect))*1.13:doc.extent*1.25;camera.pitch=Math.PI/2-.002;camera.yaw=0;updateCamera();scheduleDetail();},
    terrainReady:()=>terrainRevision===geometryVersion,
    pick,pickTerrain,roadAt,showRoadPreview,showRoadHandles,roadHandleAt,showRoadNetworkPreview,showZoning,animateGrowth,setTraffic,
    trafficSnapshot:()=>trafficSim?.snapshot()??[],
    cameraPose:()=>({...camera}),setCameraPose(pose:CameraPose){Object.assign(camera,pose);updateCamera();scheduleDetail();},showBrush,showGuideLine,showStroke,terrainFootprint,canPlace,placementCheck,preview,showGhost,clearGhost,select:setSelection,hover:setHover,
    ghostReady:()=>!!ghost?.art&&ghostId!==null,
    stats:()=>{updateLaneStats();const vegetation=scene.getSnapshot().vegetation;return {tiles:detail.size,overview:doc.tiles.length-readyKeys.size,models:[...objects.values()].filter(o=>o.art).length,skipped,failed:failed+Object.values(vegetation.models).filter(s=>s==='unavailable').length,deferredRoads:Math.max(0,doc.roadEdges.length-renderedRoads),trafficCars:trafficSim?.size??0,...laneStats,loading:objects.size-[...objects.values()].filter(o=>o.art).length+Object.values(vegetation.models).filter(s=>s==='loading').length,plants:Object.values(vegetation.instances).reduce((a,b)=>a+(b??0),0),compiled:compiler.stats(),counts:scene.getRenderCounts()};},
    async dispose(){
      if(dead)return;dead=true;generation++;terrainGeneration++;compiler.invalidateAll();window.clearTimeout(assetTimer);window.clearTimeout(fpsTimer);window.clearTimeout(trafficTimer);clearCollisionShapes();resize.disconnect();if(frame)cancelAnimationFrame(frame);
      setTraffic(false);clearGhost();setSelection(null);setHover(null);for(const item of objects.values())item.dispose();objects.clear();
      for(const src of sources.values())src.loader.dispose();sources.clear();
      for(const h of detail.values())h.dispose();detail.clear();overview?.dispose();roadArt?.dispose();legacyPlantArt?.dispose();water.dispose();
      growing.clear();growthQueue.clear();zoneMesh.removeFromParent();zoneMesh.geometry.dispose();zoneMaterial.dispose();zoneLines.removeFromParent();zoneLines.geometry.dispose();zoneLineMaterial.dispose();
      roadPreview.removeFromParent();roadPreview.geometry.dispose();roadPreviewMaterial.dispose();
      brushRing.removeFromParent();brushRing.geometry.dispose();brushRing.material.dispose();
      guideLine.removeFromParent();guideLine.geometry.dispose();guideLine.material.dispose();
      strokeMesh.removeFromParent();strokeMesh.geometry.dispose();strokeMaterial.dispose();
      boundary.removeFromParent();boundary.geometry.dispose();boundary.material.dispose();spawnMarker.remove();for(const m of poiMarkers.values())m.remove();poiMarkers.clear();for(const m of handleMarkers.values())m.remove();handleMarkers.clear();
      await scene.dispose();
    },
  };
}
export type CityStage=Awaited<ReturnType<typeof createCityStage>>;
