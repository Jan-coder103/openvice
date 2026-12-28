import './editor.css';
import { COLORS, EDGE, MAP_CELLS, MAP_LIMITS, MAP_BYTE_LIMIT, SURFACES,
  applyBrush, createEditHistory, createIslandDraft, gridIndex, islandJSON, readIslandJSON, saveIsland,
  vertexHeight, worldPoint, clearGround } from './map.ts';
import type { Brush, IslandDraft, MapProp, MapStorage, PropKind, Region, RoadKind } from './map.ts';
import { buildRoadNetwork, laneAt, ROAD_WIDTH, sampleRoad, snapRoadEndpoint } from './roads.ts';
import { customPlants, PROP_SIZES, propContains, propFootprintClear, propOutline } from './terrain.ts';
import type { Point } from '../world/island.ts';
import { openCityLibrary } from './city-library.ts';

type Tool = Brush | 'spawn' | 'main' | 'side' | 'prop' | 'select' | 'lasso' | 'pan';
const DENSITY_COLORS = {1:'#8ecd96',2:'#46c195',3:'#e18bd8'} as const;
const tools: readonly (readonly [string, readonly (readonly [Tool,string])[]])[] = [
  ['Land & water',[['land','Sand island'],['erase','Water eraser'],['spawn','Start point']]],
  ['Ground cover',[['sand','Sand'],['grass','Grass'],['dirt','Dirt'],['asphalt','Asphalt'],['concrete','Concrete']]],
  ['Shape',[['raise','Raise terrain'],['lower','Lower terrain']]],
  ['World',[['main','Main road'],['side','Side road'],['prop','Place prop'],['select','Select / move'],['lasso','Vegetation lasso'],['pan','Pan']]],
];
type Options = { map:IslandDraft; storage:MapStorage|null; history?:ReturnType<typeof createEditHistory>; onChange(map:IslandDraft):void; test(map:IslandDraft):void; exit():void };

export function openMapEditor(host:HTMLElement, options:Options) {
  let map=structuredClone(options.map), tool:Tool='land', size=12, kind:PropKind='house', density:Region['density']=2;
  let rotation=0, selected=-1, draft:Point[]=[], pos:Point|null=null;
  let dirty=false, revision=0, gone=false, zoom=1, pan={x:0,z:0};
  let gesture:{id:number; tool:Tool; point:Point; px:number; py:number}|undefined;
  const history=options.history??createEditHistory();
  let network=buildRoadNetwork(map);
  let plants=customPlants(map,network);
  let badProps=new Set(map.props.filter(p=>!propFootprintClear(map,p)));
  const el=<K extends keyof HTMLElementTagNameMap>(tag:K,text?:string)=>{
    const node=document.createElement(tag); if(text!==undefined)node.textContent=text; return node;
  };
  const button=(label:string,action:()=>void)=>{
    const b=el('button',label);b.type='button';b.addEventListener('click',action);return b;
  };
  const root=el('section');root.className='map-editor';root.setAttribute('aria-label','OpenVice map editor');
  const top=el('header');top.className='map-editor__top';
  const heading=el('h2','Island editor'), name=el('input');name.value=map.name;name.maxLength=64;
  name.setAttribute('aria-label','Map name');
  const status=el('output');status.setAttribute('role','status');status.className='map-editor__status';
  const file=el('input');file.type='file';file.accept='.json,application/json';file.hidden=true;file.setAttribute('aria-label','Map JSON file');
  const note=(text:string,bad=false)=>{status.textContent=text;status.dataset.state=bad?'error':'ready';};
  const canvas=el('canvas');canvas.tabIndex=0;canvas.setAttribute('aria-label','Map canvas');
  const ctx=canvas.getContext('2d',{alpha:false});
  if(!ctx)throw Error('The map editor needs a 2D canvas.');
  const worldLayer=el('canvas');worldLayer.width=worldLayer.height=MAP_CELLS;
  const pixels=worldLayer.getContext('2d');
  if(!pixels)throw Error('The map editor could not create its ground layer.');
  const buttons=new Map<Tool,HTMLButtonElement>();
  const sidebar=el('aside');sidebar.className='map-editor__sidebar';
  const detail=el('p');detail.className='map-editor__help';
  const radiusLabel=el('label','Brush radius '), radiusText=el('span'), slider=el('input');
  slider.type='range';slider.min='3';slider.max='36';slider.value=String(size);slider.setAttribute('aria-label','Brush radius');
  radiusLabel.append(slider,radiusText);
  slider.addEventListener('input',()=>{size=slider.valueAsNumber;refresh();});
  const propLabel=el('label','Prop model'), model=el('select');model.setAttribute('aria-label','Prop model');
  for(const [key,label] of [['house','Ranch house'],['minivan','Minivan'],['pickup','Pickup']] as const){
    const option=el('option',label);option.value=key;model.append(option);
  }
  model.addEventListener('change',()=>{kind=model.value as PropKind;refresh();});
  propLabel.append(model);
  const densities=el('div');densities.className='map-editor__row';
  const densityButtons=([1,2,3] as const).map(n=>{
    const b=button(['','Sparse','Medium','Dense'][n]!,()=>{density=n;refresh();});
    b.style.setProperty('--swatch',DENSITY_COLORS[n]);densities.append(b);return [n,b] as const;
  });
  const rotationLabel=el('label','Rotation'), rotationInput=el('input');rotationInput.type='range';rotationInput.min='-180';rotationInput.max='180';rotationInput.step='15';rotationInput.value='0';
  rotationInput.setAttribute('aria-label','Prop rotation');
  rotationLabel.append(rotationInput);
  rotationInput.addEventListener('change',()=>rotate(rotationInput.valueAsNumber*Math.PI/180));
  function rotate(value:number) {
    rotation=Math.atan2(Math.sin(value),Math.cos(value));
    if(tool==='select'&&map.props[selected]){
      const next={...map.props[selected]!,yaw:rotation};
      if(!propAllowed(next,selected)){note('That rotation would overlap another prop or leave solid ground.',true);refresh();return;}
      remember();map.props[selected]=next;changed();
    }else refresh();
  }
  const done=button('Finish shape',finishDraft), cancel=button('Cancel shape',()=>{draft=[];refresh();});
  const trash=button('Delete prop',()=>{
    if(selected<0||!map.props[selected])return;
    remember();map.props.splice(selected,1);selected=-1;changed();
  });
  const shapeActions=el('div');shapeActions.className='map-editor__row';shapeActions.append(done,cancel);
  for(const [label,list] of tools){
    const group=el('fieldset');group.append(el('legend',label));
    for(const [key,title] of list) {
      const b=button(title,()=>choose(key));b.dataset.tool=key;buttons.set(key,b);group.append(b);
    }
    sidebar.append(group);
  }
  sidebar.append(radiusLabel,propLabel,rotationLabel,densities,shapeActions,trash,detail);
  const und=button('Undo',()=>applyHistory('undo')), red=button('Redo',()=>applyHistory('redo'));
  function remember(){history.remember(map);dirty=true;}
  function applyHistory(way:'undo'|'redo'){
    const next=history[way](map);
    if(next){map=next;draft=[];selected=-1;name.value=map.name;dirty=true;changed();}
  }
  name.addEventListener('change',()=>{
    const clean=name.value.trim()||'New island';
    if(clean!==map.name){remember();map.name=clean;changed();}
    name.value=map.name;
  });
  const doSave=button('Save locally',()=>{
    try { saveIsland(options.storage,map);dirty=false;note('Saved in this browser. Export JSON to keep a separate copy.'); }
    catch(error){note(error instanceof Error?error.message:'Could not save this map.',true);}
  });
  const saveFile=button('Export JSON',()=>{
    const link=el('a'), url=URL.createObjectURL(new Blob([islandJSON(map)],{type:'application/json'}));
    link.href=url;link.download=(map.name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')||'custom-island')+'.json';
    link.click();window.setTimeout(()=>URL.revokeObjectURL(url),30_000);
    note('Map JSON exported. The original island was not changed.');
  });
  const openFile=button('Import JSON',()=>file.click());
  file.addEventListener('change',()=>{
    const selectedFile=file.files?.[0];file.value='';
    if(!selectedFile||!confirmReplace())return;
    if(selectedFile.size>MAP_BYTE_LIMIT){note('Map file is too large (500 KB maximum).',true);return;}
    const attempted=revision;
    void selectedFile.text().then(text=>{
      if(gone||revision!==attempted)return;
      const next=readIslandJSON(text);
      remember();map=next;name.value=map.name;draft=[];selected=-1;changed();
      note('Map imported. Save locally to replace your saved custom map.');
    }).catch(error=>{if(!gone)note('Import failed: '+(error instanceof Error?error.message:'unreadable file'),true);});
  });
  const fresh=button('Blank map',()=>{
    if(!confirmReplace())return;
    remember();map=createIslandDraft();name.value=map.name;draft=[];selected=-1;tool='land';changed();
    note('Blank map opened. The saved custom map is unchanged until you save.');
  });
  const play=button('Test map',()=>{
    if(!map.spawn||!clearGround(map,map.spawn)||map.props.some(p=>propContains(p,map.spawn!,.55))){
      note('Put the start point on clear, dry land before testing.',true);return;
    }
    options.test(structuredClone(map));
  });
  const home=button('Main menu',()=>options.exit());
  const libraryHost=el('div');libraryHost.hidden=true;libraryHost.style.gridColumn='1/-1';
  let library:{dispose():void;refresh():Promise<void>}|undefined;
  const cities=button('Cities',()=>{
    libraryHost.hidden=!libraryHost.hidden;
    cities.setAttribute('aria-pressed',String(!libraryHost.hidden));
    if(!libraryHost.hidden){
      library??=openCityLibrary(libraryHost,{currentDraft:()=>structuredClone(map),note});
      void library.refresh();
    }
  });
  top.append(heading,name,fresh,und,red,doSave,openFile,saveFile,cities,play,home,file);
  const stage=el('div');stage.className='map-editor__stage';stage.append(canvas);
  root.append(top,sidebar,stage,libraryHost,status);host.append(root);

  function confirmReplace(){return !dirty||window.confirm('Replace the current draft? You can undo this.');}
  function choose(next:Tool){if(tool!==next) draft=[]; tool=next;refresh();}
  function propAllowed(next:MapProp, except=-1){
    const radius=Math.hypot(PROP_SIZES[next.kind][0],PROP_SIZES[next.kind][2])*.34;
    return propFootprintClear(map,next)&&!map.props.some((p,i)=>i!==except&&
      (propContains(p,next.point,radius)||propContains(next,p.point,.4)))&&(!map.spawn||!propContains(next,map.spawn,.60));
  }
  function finishDraft(){
    if(tool==='main'||tool==='side'){
      if(draft.length<2){note('Add two or more road points.',true);return;}
      if(map.roads.length>=MAP_LIMITS.roads){note('This map has reached the road limit.',true);return;}
      if(tool==='side'&&!map.roads.some(r=>r.kind==='main')){note('Draw a main road first.',true);return;}
      const last=draft.at(-1)!;
      const points=[...draft.slice(0,-1),snapRoadEndpoint(map.roads,last,tool)];
      if(points.some((p,i)=>i>0&&Math.hypot(p.x-points[i-1]!.x,p.z-points[i-1]!.z)<.5)){
        note('Keep road points at least half a metre apart.',true);return;
      }
      remember();map.roads.push({kind:tool,points});draft=[];changed();
      const error=network.roads.at(-1)?.error;
      note(error?(error+'. This road stays out of play until you fix the terrain or undo it.'):'Road added. Blue arrows show generated traffic lanes.',!!error);
    }else if(tool==='lasso'){
      if(draft.length<3||polygonArea(draft)<3){note('Draw a larger closed area with the lasso.',true);draft=[];refresh();return;}
      if(map.regions.length>=MAP_LIMITS.regions){note('This map has reached the vegetation region limit.',true);return;}
      remember();map.regions.push({points:draft,density});draft=[];changed();note('Vegetation region added.');
    }
  }
  function polygonArea(points:readonly Point[]){
    return Math.abs(points.reduce((sum,p,i)=>{const n=points[(i+1)%points.length]!;return sum+p.x*n.z-p.z*n.x;},0))/2;
  }
  function changed(){
    revision++;
    network=buildRoadNetwork(map);plants=customPlants(map,network);
    badProps=new Set(map.props.filter(p=>!propFootprintClear(map,p)));
    groundDirty=true;
    options.onChange(structuredClone(map));
    const broken=network.roads.filter(r=>r.error).length;
    const invalid=broken+badProps.size;
    note(invalid ? invalid+' invalid road(s) or prop(s), shown in red and excluded from play.' : 'Draft edited. Save locally or export JSON.',!!invalid);
    refresh();
  }
  function refresh(){
    for(const [key,b] of buttons)b.setAttribute('aria-pressed',String(tool===key));
    for(const [key,b] of densityButtons)b.setAttribute('aria-pressed',String(density===key));
    radiusText.textContent=size+' m';
    propLabel.hidden=tool!=='prop';
    rotationLabel.hidden=tool!=='prop'&&tool!=='select';
    rotationInput.value=String(Math.round(rotation*180/Math.PI));
    densities.hidden=tool!=='lasso';
    shapeActions.hidden=!(tool==='main'||tool==='side'||tool==='lasso');
    trash.hidden=tool!=='select'||selected<0;
    und.disabled=!history.canUndo();red.disabled=!history.canRedo();
    detail.textContent=tool==='main'||tool==='side'?'Click points along the road, then Finish shape or Enter. Ends snap to existing roads.'
      : tool==='lasso'?'Drag a loop around an area. Pick a colour to set plant density.'
      : tool==='prop'||tool==='select'?'Click to place or select. Drag a selected prop to move it. Use Q/E or the slider to rotate.'
      : 'Drag to paint. Shift + wheel changes radius; wheel zooms; right-drag pans.';
    requestDraw();
  }
  function view(){
    const rect=canvas.getBoundingClientRect();
    const scale=Math.min(rect.width,rect.height)/(2*EDGE)*zoom;
    return {rect,scale,x:rect.width/2+pan.x,z:rect.height/2+pan.z};
  }
  function pointer(event:MouseEvent){
    const v=view();
    return worldPoint((event.clientX-v.rect.left-v.x)/v.scale,(event.clientY-v.rect.top-v.z)/v.scale);
  }
  const brush=(t:Tool):t is Brush=>['land','erase','raise','lower','sand','grass','dirt','asphalt','concrete'].includes(t);
  const drag=(event:PointerEvent)=>{
    pos=pointer(event);
    const g=gesture;
    if(g&&g.id===event.pointerId){
      if(g.tool==='pan'){pan.x+=event.clientX-g.px;pan.z+=event.clientY-g.py;}
      else if(brush(g.tool)){
        const d=Math.hypot(pos.x-g.point.x,pos.z-g.point.z);
        const steps=Math.max(1,Math.ceil(d/Math.max(1.4,size*.22)));
        for(let i=1;i<=steps;i++)applyBrush(map,{x:g.point.x+(pos.x-g.point.x)*i/steps,z:g.point.z+(pos.z-g.point.z)*i/steps},size,g.tool);
        groundDirty=true;
      }else if(g.tool==='lasso'&&draft.length<MAP_LIMITS.polygonPoints&&Math.hypot(pos.x-g.point.x,pos.z-g.point.z)>=1)draft.push(pos);
      else if(g.tool==='select'&&selected>=0&&map.props[selected]){
        const next={...map.props[selected]!,point:pos};
        if(propAllowed(next,selected))map.props[selected]=next;
      }
      if(g.tool!=='lasso'||draft.at(-1)===pos)g.point=pos;
      g.px=event.clientX;g.py=event.clientY;
    }
    requestDraw();
  };
  canvas.addEventListener('pointerdown',event=>{
    if(gesture)return;
    const p=pointer(event);pos=p;
    if(event.button===2||event.button===1||tool==='pan'){gesture={id:event.pointerId,tool:'pan',point:p,px:event.clientX,py:event.clientY};}
    else if(event.button!==0)return;
    else if(brush(tool)){remember();applyBrush(map,p,size,tool);groundDirty=true;gesture={id:event.pointerId,tool,point:p,px:event.clientX,py:event.clientY};}
    else if(tool==='spawn'){
      if(!clearGround(map,p)||map.props.some(prop=>propContains(prop,p,.55))){note('Start must be on clear land.',true);return;}
      remember();map.spawn=p;changed();
    }else if(tool==='main'||tool==='side'){
      if(draft.length<MAP_LIMITS.roadPoints)draft.push(draft.length?p:snapRoadEndpoint(map.roads,p,tool));
      refresh();
    }else if(tool==='lasso'){draft=[p];gesture={id:event.pointerId,tool,point:p,px:event.clientX,py:event.clientY};}
    else if(tool==='prop'){
      const prop={kind,point:p,yaw:rotation};
      if(map.props.length>=MAP_LIMITS.props||!propAllowed(prop)){note('Prop needs room and stable dry ground.',true);return;}
      remember();map.props.push(prop);changed();
    }else if(tool==='select'){
      selected=-1;
      for(let i=map.props.length-1;i>=0;i--)if(propContains(map.props[i]!,p,.6)){selected=i;break;}
      refresh();
      if(selected>=0){remember();rotation=map.props[selected]!.yaw;gesture={id:event.pointerId,tool,point:p,px:event.clientX,py:event.clientY};}
    }
    if(gesture)canvas.setPointerCapture(event.pointerId);
    canvas.focus();requestDraw();
  });
  canvas.addEventListener('pointermove',drag);
  const end=(event:PointerEvent)=>{
    if(!gesture||gesture.id!==event.pointerId)return;
    const g=gesture;gesture=undefined;
    if(g.tool==='lasso'){if(event.type==='pointercancel'){draft=[];refresh();}else finishDraft();}
    else if(g.tool!=='pan')changed();
  };
  canvas.addEventListener('pointerup',end);canvas.addEventListener('pointercancel',end);canvas.addEventListener('lostpointercapture',end);
  canvas.addEventListener('contextmenu', event=>event.preventDefault());
  canvas.addEventListener('wheel',event=>{
    event.preventDefault();
    if(event.shiftKey){size=Math.max(3,Math.min(36,size+(event.deltaY<0?2:-2)));slider.value=String(size);refresh();return;}
    const p=pointer(event), prev=view();
    zoom=Math.max(.65,Math.min(5,zoom*Math.exp(-event.deltaY*.001)));
    const cur=view();
    pan.x+=(prev.scale-cur.scale)*p.x;pan.z+=(prev.scale-cur.scale)*p.z;requestDraw();
  },{passive:false});

  const keys=(event:KeyboardEvent)=>{
    if(event.key==='Escape'){
      event.preventDefault();event.stopImmediatePropagation();
      if(draft.length){draft=[];refresh();}else options.exit();
      return;
    }
    if(event.target instanceof HTMLInputElement||event.target instanceof HTMLSelectElement||event.defaultPrevented)return;
    const key=event.key.toLowerCase();
    if((event.ctrlKey||event.metaKey)&&['z','y'].includes(key)){
      event.preventDefault();applyHistory(key==='y'||event.shiftKey?'redo':'undo');
    }else if(key==='enter'&&draft.length){event.preventDefault();finishDraft();}
    else if((key==='q'||key==='e')&&(tool==='prop'||tool==='select'))rotate(rotation+(key==='q'?-1:1)*Math.PI/12);
    else if(key==='delete'&&selected>=0&&tool==='select')trash.click();
  };
  window.addEventListener('keydown',keys,true);
  let frame=0,groundDirty=true;
  const observer=new ResizeObserver(()=>requestDraw());observer.observe(stage);
  function requestDraw(){if(!frame&&!gone)frame=requestAnimationFrame(draw);}
  function draw(){
    frame=0;
    const v=view();
    if(v.rect.width<1||v.rect.height<1)return;
    const dpr=Math.min(2,window.devicePixelRatio||1);
    const w=Math.round(v.rect.width*dpr),h=Math.round(v.rect.height*dpr);
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
    if(groundDirty){
      const data=pixels!.createImageData(MAP_CELLS,MAP_CELLS);
      for(let z=0;z<MAP_CELLS;z++)for(let x=0;x<MAP_CELLS;x++){
        const i=gridIndex(x,z), s=SURFACES[map.land[i]!]!;
        const color=parseInt(COLORS[s].slice(1),16);
        const a=vertexHeight(map,x,z),east=vertexHeight(map,x+1,z),south=vertexHeight(map,x,z+1);
        const light=s==='water'?1:Math.max(.66,Math.min(1.23,.99+(east-a)*.22-(south-a)*.28+a*.010));
        for(let c=0;c<3;c++)data.data[i*4+c]=((color>>(16-c*8))&255)*light;
        data.data[i*4+3]=255;
      }
      pixels!.putImageData(data,0,0);groundDirty=false;
    }
    const c=ctx!;
    c.setTransform(dpr,0,0,dpr,0,0);c.fillStyle='#206787';c.fillRect(0,0,v.rect.width,v.rect.height);
    c.translate(v.x,v.z);c.scale(v.scale,v.scale);c.imageSmoothingEnabled=false;
    c.drawImage(worldLayer,-EDGE,-EDGE,2*EDGE,2*EDGE);
    c.strokeStyle='#e6f4f081';c.lineWidth=1/v.scale;c.strokeRect(-EDGE,-EDGE,2*EDGE,2*EDGE);
    const path=(points:readonly Point[],closed=false)=>{
      c.beginPath();for(const [i,p]of points.entries())i?c.lineTo(p.x,p.z):c.moveTo(p.x,p.z);
      if(closed)c.closePath();
    };
    const dot=(p:Point,r:number,fill:string)=>{c.beginPath();c.arc(p.x,p.z,r,0,Math.PI*2);c.fillStyle=fill;c.fill();};
    for(const region of map.regions){
      path(region.points,true);c.fillStyle=DENSITY_COLORS[region.density]+'60';c.fill();
      c.strokeStyle=DENSITY_COLORS[region.density];c.lineWidth=1.5/v.scale;c.stroke();
    }
    for(const plant of plants)dot(plant.origin,plant.model.startsWith('palm')?1.2:.68,'#236c52');
    c.lineJoin='round';c.lineCap='round';
    for(const road of network.roads){
      path(road.points);c.strokeStyle=road.error?'#e26f64':'#4a505b';c.lineWidth=ROAD_WIDTH[road.kind];c.stroke();
    }
    for(const lane of network.lanes){
      path(lane.points);c.strokeStyle='#63e1ff';c.lineWidth=1.35/v.scale;
      c.shadowColor='#36a9ff';c.shadowBlur=3;c.stroke();c.shadowBlur=0;
      for(let at=4;at<lane.length;at+=12){
        const p=laneAt(lane,at), d=1.8/v.scale;
        c.save();c.translate(p.x,p.z);c.rotate(-p.yaw);
        path([{x:-d,z:-d},{x:0,z:d*1.5},{x:d,z:-d}],true);c.fillStyle='#8feaff';c.fill();c.restore();
      }
    }
    for(const p of network.loose)dot(p,2.4/v.scale,'#ffc078');
    for(const [i,prop] of map.props.entries()){
      path(propOutline(prop),true);c.fillStyle=badProps.has(prop)?'#e26f64':prop.kind==='house'?'#f0a26e':'#f1df91';c.fill();
      c.strokeStyle=i===selected?'#fff':'#373d4f';c.lineWidth=(i===selected?2:1)/v.scale;c.stroke();
    }
    if(map.spawn){dot(map.spawn,7/v.scale,'#192e33');dot(map.spawn,4.5/v.scale,'#fff78c');}
    if(draft.length){
      const road=tool==='main'||tool==='side', points=pos&&road?[...draft,pos]:draft;
      path(road&&points.length>=2?sampleRoad({kind:tool as RoadKind,points}):points);
      c.strokeStyle='#e6fbff';c.lineWidth=2/v.scale;c.setLineDash([5/v.scale,4/v.scale]);c.stroke();c.setLineDash([]);
      for(const p of draft)dot(p,3/v.scale,'#fff');
    }
    if(pos&&brush(tool)){
      c.beginPath();c.arc(pos.x,pos.z,size,0,Math.PI*2);c.lineWidth=1.4/v.scale;c.strokeStyle='#fff';c.stroke();
    }
  }
  refresh();note('Start with the sand brush. Paint land, then place a start point.');
  return {dispose(){if(gone)return;gone=true;library?.dispose();window.removeEventListener('keydown',keys,true);observer.disconnect();cancelAnimationFrame(frame);root.remove();}};
}
