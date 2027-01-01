import { CITY_LIMITS } from './city.ts';
import type { CityDocument, CityOp, Placement, RoadEdge, RoadNode } from './city.ts';
import { cityGround, createCityGroundSampler } from './city-view-data.ts';
import { PROP_SIZES } from './terrain.ts';
import type { FootprintLookup } from './city-terrain-brush.ts';
import type { Point } from '../world/island.ts';
import { indexOutgoing } from '../traffic/connections.ts';
import { createSignalControl } from '../traffic/signals.ts';
import type { SignalMovement } from '../traffic/signals.ts';
import { along, carriageHalf, distance, edgePath, lengths, mix, offset, project, roadHalf, roadProfile, roadSupported, sampledPath } from './city-road-profiles.ts';
import type { RoadProfile } from './city-road-profiles.ts';

const EPS=1e-5,MAX_ROADS=128,MAX_POINTS=4096,MAX_METRES=16000,BRIDGE_MAX_GRADE=.24,GROUND_MAX_GRADE=.45,GROUND_MAX_CROSS_GRADE=.45,CLEARANCE=3.5;
const same=(a:Point,b:Point)=>distance(a,b)<EPS;
const cross=(x:number,z:number,u:number,v:number)=>x*v-z*u;
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
export type SnapOptions={grid:boolean;angle:boolean;length:boolean;roads:boolean};
export const DEFAULT_SNAPS:SnapOptions={grid:true,angle:true,length:false,roads:true};
export type SnapResult={point:Point;guide:string};
export function snapRoadPoint(doc:CityDocument,p:Point,anchor:Point|null,snaps:SnapOptions):SnapResult{
  let q={...p},guide='Free';
  if(snaps.grid){q={x:Math.round(q.x/4)*4,z:Math.round(q.z/4)*4};guide='Grid';}
  if(anchor&&(snaps.angle||snaps.length)){
    let angle=Math.atan2(q.z-anchor.z,q.x-anchor.x),len=distance(q,anchor),base=0;
    if(snaps.angle&&snaps.roads){
      let nearest=5;
      for(const edge of doc.roadEdges)if(roadSupported(edge)&&!roadProfile(edge.profile)!.bridge){
        const hit=project(edgePath(edge),anchor);if(hit&&hit.d<nearest){nearest=hit.d;base=Math.atan2(hit.dz,hit.dx);}
      }
    }
    if(snaps.angle){angle=base+Math.round((angle-base)/(Math.PI/12))*Math.PI/12;guide='Angle';}
    if(snaps.length){len=Math.round(len/5)*5;guide=snaps.angle?'Angle + length':'Length';}
    q={x:anchor.x+Math.cos(angle)*len,z:anchor.z+Math.sin(angle)*len};
  }
  if(snaps.roads){
    let best=5;for(const node of doc.roadNodes)if(node.grade===0&&distance(node.point,p)<best){q={...node.point};best=distance(node.point,p);guide='Junction';}
    for(const edge of doc.roadEdges)if(guide!=='Junction'&&roadSupported(edge)&&!roadProfile(edge.profile)!.bridge){
      const hit=project(edgePath(edge),p);if(hit&&hit.d<best-.001){best=hit.d;q=hit.point;guide='Road';}
    }
  }
  const half=doc.extent/2-.001;
  return {point:{x:clamp(q.x,-half,half),z:clamp(q.z,-half,half)},guide};
}
export function gridRoadPaths(a:Point,b:Point,spacing:number):Point[][]{
  const minX=Math.min(a.x,b.x),minZ=Math.min(a.z,b.z),maxX=Math.max(a.x,b.x),maxZ=Math.max(a.z,b.z);
  const x=maxX-minX,z=maxZ-minZ,step=clamp(spacing,20,80);
  if(x<step*.75||z<step*.75)return [];
  const cols=Math.min(8,Math.max(1,Math.round(x/step))),rows=Math.min(8,Math.max(1,Math.round(z/step))),out:Point[][]=[];
  for(let i=0;i<=cols;i++){const px=minX+x*i/cols;out.push([{x:px,z:minZ},{x:px,z:maxZ}]);}
  for(let i=0;i<=rows;i++){const pz=minZ+z*i/rows;out.push([{x:minX,z:pz},{x:maxX,z:pz}]);}
  return out;
}

type Crossing={point:Point;t:number;u:number;angle:number;overlap:boolean};
function intersection(a:Point,b:Point,c:Point,d:Point):Crossing|null{
  const x=b.x-a.x,z=b.z-a.z,u=d.x-c.x,v=d.z-c.z,dx=c.x-a.x,dz=c.z-a.z,det=cross(x,z,u,v);
  const l=Math.hypot(x,z),m=Math.hypot(u,v);if(l<EPS||m<EPS)return null;
  if(Math.abs(det)<EPS*l*m){
    if(Math.abs(cross(dx,dz,x,z))>EPS*l)return null;
    const t0=(dx*x+dz*z)/(l*l),t1=t0+(u*x+v*z)/(l*l),lo=Math.max(0,Math.min(t0,t1)),hi=Math.min(1,Math.max(t0,t1));
    if(hi<lo-EPS)return null;
    const p=mix(a,b,clamp(lo,0,1)),hit=((p.x-c.x)*u+(p.z-c.z)*v)/(m*m);
    return {point:p,t:clamp(lo,0,1),u:clamp(hit,0,1),angle:0,overlap:hi-lo>EPS};
  }
  const t=cross(dx,dz,u,v)/det,w=cross(dx,dz,x,z)/det;
  if(t < -EPS||t>1+EPS||w < -EPS||w>1+EPS)return null;
  return {point:mix(a,b,clamp(t,0,1)),t:clamp(t,0,1),u:clamp(w,0,1),angle:Math.asin(clamp(Math.abs(det)/(l*m),0,1)),overlap:false};
}
function segmentDistance(a:Point,b:Point,c:Point,d:Point){
  return Math.min(project([a,b],c)!.d,project([a,b],d)!.d,project([c,d],a)!.d,project([c,d],b)!.d);
}
type Route={edge:RoadEdge;profile:RoadProfile;points:Point[];at:number[];total:number};
export function roadRoute(edge:RoadEdge):Route|null{
  if(!roadSupported(edge))return null;const p=roadProfile(edge.profile)!,points=edgePath(edge),at=lengths(points);
  return {edge,profile:p,points,at,total:at.at(-1)!};
}
function ground(doc:CityDocument,p:Point){return cityGround(doc,p);}
export function roadDeckY(doc:CityDocument,r:Route,s:number,p:Point){
  if(!r.profile.bridge)return ground(doc,p).y+.075;
  const start=ground(doc,r.points[0]!).y+.075,end=ground(doc,r.points.at(-1)!).y+.075,deck=r.edge.deckHeight!;
  return Math.min(deck,start+Math.max(0,s)*.20,end+Math.max(0,r.total-s)*.20);
}
function crossingClearance(doc:CityDocument,bridge:Route,s:number,groundRoad:Route,angle:number){
  const reach=roadHalf(groundRoad.profile)/Math.max(.35,Math.sin(angle));
  for(const delta of [-reach,0,reach]){
    const distance=clamp(s+delta,0,bridge.total),a=along(bridge.points,bridge.at,distance),near=project(groundRoad.points,a.point);
    if(!near||roadDeckY(doc,bridge,distance,a.point)-roadDeckY(doc,groundRoad,near.s,a.point)<CLEARANCE)return false;
  }
  return true;
}
function bridgeHeight(doc:CityDocument,points:Point[]){
  const a=ground(doc,points[0]!).y,b=ground(doc,points.at(-1)!).y;
  return Math.max(a,b,doc.settings.waterLevel+4.5)+.1;
}
function validateRoute(doc:CityDocument,r:Route):string|null{
  if(r.points.length<2||r.points.length>CITY_LIMITS.roadPoints||r.total<Math.max(5,roadHalf(r.profile)*2+1))return 'Road is too short or too complex.';
  if(r.total>doc.extent*1.6)return 'Road is too long; split it into smaller segments.';
  for(let i=1;i<r.points.length;i++)if(distance(r.points[i-1]!,r.points[i]!)<.01)return 'Road contains a duplicate point.';
  for(let i=1;i<r.points.length;i++)for(let j=i+2;j<r.points.length;j++){
    const a=intersection(r.points[i-1]!,r.points[i]!,r.points[j-1]!,r.points[j]!);
    if(a)return 'Road crosses itself.';
  }
  // Reject reversals and sharp folds that would invert offset strips.
  for(let i=1;i<r.points.length-1;i++){
    const a=r.points[i-1]!,b=r.points[i]!,c=r.points[i+1]!,u=distance(a,b),v=distance(b,c);
    const dot=((b.x-a.x)*(c.x-b.x)+(b.z-a.z)*(c.z-b.z))/(u*v);
    if(dot<.4)return 'Turn is too sharp; draw a wider curve.';
  }
  if(r.profile.bridge){
    const start=ground(doc,r.points[0]!),end=ground(doc,r.points.at(-1)!);
    if(start.surface==='water'||end.surface==='water')return 'Bridge requires dry abutments.';
    if((r.edge.deckHeight!-start.y)/.20+(r.edge.deckHeight!-end.y)/.20+4>r.total)return 'Bridge needs more length for its approach ramps.';
  }
  const points=sampledPath(r.points,1.8),at=lengths(points),half=roadHalf(r.profile);
  // Ground roads follow the terrain. Moderate grades and banks are valid;
  // measure each lane/shoulder along its own path, not the centreline
  // distance (which underestimates the outside of curves).
  const sampleGround=createCityGroundSampler(doc);
  let prev:{point:Point;y:number}[]|null=null;
  const lateral=new Set([-half,-carriageHalf(r.profile),0,carriageHalf(r.profile),half]);
  const across=Math.ceil(half*2/1.5);
  for(let n=1;n<across;n++)lateral.add(-half+2*half*n/across);
  const sorted=[...lateral].sort((a,b)=>a-b);
  for(let i=0;i<points.length;i++){
    const p=points[i]!,s=at[i]!,a=points[Math.max(0,i-1)]!,b=points[Math.min(points.length-1,i+1)]!,d=distance(a,b)||1;
    const samples:{point:Point;y:number}[]=[];
    for(const k of sorted){
      const q=offset(p,(b.x-a.x)/d,(b.z-a.z)/d,k),g=sampleGround(q);
      if(Math.abs(q.x)>=doc.extent/2||Math.abs(q.z)>=doc.extent/2)return 'Road leaves the map.';
      const y=r.profile.bridge?roadDeckY(doc,r,s,q):g.y+.075;
      if(!r.profile.bridge){
        if(g.surface==='water'||g.y<doc.settings.waterLevel+.01)return 'Road or sidewalk leaves dry ground. Use a bridge.';
      }else{
        if((s<3||r.total-s<3)&&g.surface==='water')return 'Bridge shoulder needs dry land at both ends.';
        if(g.surface!=='water'&&g.y>y+.05)return 'Bridge deck intersects terrain.';
      }
      samples.push({point:q,y});
    }
    if(!r.profile.bridge&&samples.some((v,j)=>j>0&&Math.abs(v.y-samples[j-1]!.y)>distance(v.point,samples[j-1]!.point)*GROUND_MAX_CROSS_GRADE+.005))
      return 'Road cross-slope is too steep.';
    if(prev&&samples.some((v,j)=>Math.abs(v.y-prev![j]!.y)>(r.profile.bridge?at[i]!-at[i-1]!:distance(v.point,prev![j]!.point))*(r.profile.bridge?BRIDGE_MAX_GRADE:GROUND_MAX_GRADE)+.005))
      return 'Road grade is too steep. Level the terrain first.';
    prev=samples;
  }
  return null;
}
function supportedSize(doc:CityDocument){
  if(doc.roadEdges.length>(doc.originalSource?256:MAX_ROADS)||doc.roadEdges.reduce((n,r)=>n+r.points.length,0)>MAX_POINTS||doc.placements.length>2048||doc.parcels.length>512)return 'Imported infrastructure exceeds the current editing budget.';
  if(doc.roadEdges.some(e=>!roadSupported(e)))return 'An imported road profile or grade is unsupported.';
  const routes=doc.roadEdges.map(e=>roadRoute(e)!);
  if(routes.reduce((n,r)=>n+r.points.length,0)>MAX_POINTS||routes.reduce((n,r)=>n+r.total,0)>MAX_METRES)return 'Imported road geometry exceeds the current editing budget.';
  const nodes=new Map(doc.roadNodes.map(n=>[n.id,n]));
  if(routes.some(r=>{const a=nodes.get(r.edge.from),b=nodes.get(r.edge.to);return !a||!b||a.grade!==0||b.grade!==0||!same(a.point,r.points[0]!)||!same(b.point,r.points.at(-1)!);}))return 'Imported road endpoints do not match their junctions.';
  return null;
}
function footprintRadius(p:Placement,lookup?:FootprintLookup){
  const legacy=p.assetId.startsWith('legacy:')?PROP_SIZES[p.assetId.slice(7) as keyof typeof PROP_SIZES]:undefined;
  const f=lookup?.(p)??(legacy?{minX:-legacy[0]/2,maxX:legacy[0]/2,minZ:-legacy[2]/2,maxZ:legacy[2]/2}:null);
  return f?Math.hypot(Math.max(Math.abs(f.minX),Math.abs(f.maxX)),Math.max(Math.abs(f.minZ),Math.abs(f.maxZ)))*p.scale:null;
}
function pointInPolygon(p:Point,polygon:readonly Point[]){
  let inside=false;
  for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){
    const a=polygon[i]!,b=polygon[j]!;
    if((a.z>p.z)!==(b.z>p.z)&&p.x<(b.x-a.x)*(p.z-a.z)/(b.z-a.z)+a.x)inside=!inside;
  }
  return inside;
}
function intersectsParcel(r:Route,polygon:Point[]){
  const width=roadHalf(r.profile)+.2;
  for(let i=1;i<r.points.length;i++){
    const a=r.points[i-1]!,b=r.points[i]!;
    if(pointInPolygon(a,polygon)||pointInPolygon(b,polygon))return true;
    for(let j=0;j<polygon.length;j++){
      const c=polygon[j]!,d=polygon[(j+1)%polygon.length]!;
      if(intersection(a,b,c,d)||segmentDistance(a,b,c,d)<width)return true;
    }
  }
  return false;
}
function protect(doc:CityDocument,r:Route,lookup?:FootprintLookup,upgradeId?:string){
  const width=roadHalf(r.profile),oldEdge=upgradeId&&doc.roadEdges.find(e=>e.id===upgradeId),old=oldEdge?roadRoute(oldEdge):null;
  for(const p of doc.placements){
    if(p.origin==='generated'&&p.role==='road-fixture')continue;
    const radius=footprintRadius(p,lookup);if(radius===null)return 'Unknown object footprint: '+p.assetId;
    const clearance=(project(r.points,p.point)?.d??Infinity)-width-radius;
    // Imported fixed street furniture may already overlap the conservative
    // radius. A repair that does not make that existing contact worse is
    // allowed; never move the asset or grant clearance to a new conflict.
    const prior=old?(project(old.points,p.point)?.d??Infinity)-roadHalf(old.profile)-radius:Infinity;
    if(clearance<.2&&(prior>=.2||clearance<prior-.005))return 'Protected object: '+p.assetId;
  }
  for(const p of doc.parcels){
    if(p.accessEdgeId===upgradeId&&!r.profile.frontage)return 'Upgrade would remove access to parcel '+p.id;
    if(intersectsParcel(r,p.points))return 'Protected parcel: '+p.id;
  }
  return null;
}
type Cut={s:number;point:Point;node:string};
export type RoadPlan={ops:CityOp[];nextId:number;error:string|null;edges:RoadEdge[]};
type Scratch={nodes:Map<string,RoadNode>;edges:Map<string,RoadEdge>;nextId:number;used:Set<string>};
function scratch(doc:CityDocument):Scratch{
  return {nodes:new Map(doc.roadNodes.map(n=>[n.id,n])),edges:new Map(doc.roadEdges.map(e=>[e.id,e])),nextId:doc.nextId,
    used:new Set([...doc.roadNodes,...doc.roadEdges,...doc.placements,...doc.parcels,...doc.zones].map(n=>n.id))};
}
function idFor(s:Scratch,prefix:string){let id:string;do{id=prefix+'-'+(s.nextId++).toString(36);}while(s.used.has(id));s.used.add(id);return id;}
function nodeFor(s:Scratch,p:Point){
  const match=[...s.nodes.values()].find(n=>n.grade===0&&same(n.point,p));
  if(match)return match.id;
  const id=idFor(s,'road-node');s.nodes.set(id,{id,point:{...p},grade:0});return id;
}
function cutsFor(r:Route,nodeA:string,nodeB:string):Cut[]{return [{s:0,point:r.points[0]!,node:nodeA},{s:r.total,point:r.points.at(-1)!,node:nodeB}];}
function piece(r:Route,a:Cut,b:Cut){
  const points=[a.point];for(let i=1;i<r.points.length-1;i++)if(r.at[i]!>a.s+EPS&&r.at[i]!<b.s-EPS)points.push(r.points[i]!);
  if(!same(points.at(-1)!,b.point))points.push(b.point);return points;
}
function applyCuts(s:Scratch,r:Route,cuts:Cut[],newEdge:boolean){
  cuts=cuts.map(c=>{const node=nodeFor(s,c.point);return {...c,node,point:s.nodes.get(node)!.point};});
  cuts.sort((a,b)=>a.s-b.s||a.node.localeCompare(b.node));
  const unique:Cut[]=[];for(const cut of cuts){
    const prev=unique.at(-1);if(prev&&Math.abs(prev.s-cut.s)<.001){if(prev.node!==cut.node)unique[unique.length-1]=cut;continue;}unique.push(cut);
  }
  if(unique.length===2&&!newEdge&&unique[0]!.node===r.edge.from&&unique[1]!.node===r.edge.to)return null;
  for(let i=1;i<unique.length;i++){
    const a=unique[i-1]!,b=unique[i]!;
    if(b.s-a.s<Math.max(5,roadHalf(r.profile)*2+1))return 'Junctions are too close for this road width.';
    const points=piece(r,a,b);
    if(points.length>CITY_LIMITS.roadPoints)return 'Road split exceeds the path limit.';
    const id=i===1?r.edge.id:idFor(s,'road-edge');
    s.edges.set(id,{...r.edge,id,from:a.node,to:b.node,geometry:'polyline',points});
  }
  return null;
}
function addOne(doc:CityDocument,s:Scratch,points:Point[],profile:RoadProfile,lookup?:FootprintLookup):string|null{
  const id=idFor(s,'road-edge'),edge:RoadEdge={id,from:'',to:'',profile:profile.id,points,geometry:'polyline',grade:profile.bridge?1:0,
    ...(profile.bridge?{deckHeight:bridgeHeight(doc,points)}:{})};
  const r=roadRoute(edge)!;let err=validateRoute(doc,r)??protect(doc,r,lookup);if(err)return err;
  edge.from=nodeFor(s,points[0]!);edge.to=nodeFor(s,points.at(-1)!);
  const cuts=cutsFor(r,edge.from,edge.to),changed=new Map<string,{route:Route;cuts:Cut[]}>();
  for(const other of s.edges.values()){
    const o=roadRoute(other)!;let min=Infinity,hasCross=false;const joins:{rs:number;os:number;reach:number}[]=[];
    for(let i=1;i<r.points.length;i++)for(let j=1;j<o.points.length;j++){
      const a=r.points[i-1]!,b=r.points[i]!,c=o.points[j-1]!,d=o.points[j]!;
      if(Math.max(a.x,b.x)+roadHalf(r.profile)+roadHalf(o.profile)<Math.min(c.x,d.x)||Math.max(c.x,d.x)+roadHalf(r.profile)+roadHalf(o.profile)<Math.min(a.x,b.x)||
        Math.max(a.z,b.z)+roadHalf(r.profile)+roadHalf(o.profile)<Math.min(c.z,d.z)||Math.max(c.z,d.z)+roadHalf(r.profile)+roadHalf(o.profile)<Math.min(a.z,b.z))continue;
      const hit=intersection(a,b,c,d);if(!hit){min=Math.min(min,segmentDistance(a,b,c,d));continue;}
      hasCross=true;if(hit.overlap)return 'Roads overlap; use Upgrade instead.';
      const rs=r.at[i-1]!+hit.t*(r.at[i]!-r.at[i-1]!),os=o.at[j-1]!+hit.u*(o.at[j]!-o.at[j-1]!);
      const rend=rs<EPS||r.total-rs<EPS,oend=os<EPS||o.total-os<EPS;
      joins.push({rs,os,reach:(roadHalf(r.profile)+roadHalf(o.profile))/Math.max(.35,Math.sin(hit.angle))+3});
      if(r.profile.bridge||o.profile.bridge){
        if(!((r.profile.bridge?rend:oend)&&!(r.profile.bridge&&o.profile.bridge))&&!(rend&&oend)){
          if(r.profile.bridge&&o.profile.bridge)return 'Overlapping bridge decks are not supported.';
          if(!crossingClearance(doc,r.profile.bridge?r:o,r.profile.bridge?rs:os,r.profile.bridge?o:r,hit.angle))
            return 'Bridge crossing lacks vertical clearance.';
          continue;
        }
      }
      if(o.profile.id==='roundabout'&&r.profile.id!=='roundabout'){
        if(!rend)return 'An approach must end at the roundabout, not cross its centre.';
        const adjacent=rs<EPS?r.points[1]!:r.points.at(-2)!;
        if(cross(d.x-c.x,d.z-c.z,adjacent.x-hit.point.x,adjacent.z-hit.point.z)<=EPS)return 'Approach the roundabout from outside the circle.';
      }
      if(hit.angle<Math.PI/9&&!(rend&&oend))return 'Junction angle is too shallow.';
      // Existing endpoint IDs take priority, and crossings share exactly one node.
      const node=nodeFor(s,hit.point);
      const q=s.nodes.get(node)?.point??hit.point;
      cuts.push({s:rs,point:q,node});
      if(!changed.has(other.id))changed.set(other.id,{route:o,cuts:cutsFor(o,other.from,other.to)});
      changed.get(other.id)!.cuts.push({s:os,point:q,node});
    }
    const width=roadHalf(r.profile)+roadHalf(o.profile);
    if(!hasCross&&min<width-.1)return 'Road corridors overlap. Leave more space.';
    if(hasCross){
      // Check proximity away from the actual junction, e.g. a curve that
      // crosses once and then runs alongside the other road.
      for(let rs=0;rs<=r.total;rs+=3){
        const q=along(r.points,r.at,rs),otherHit=project(o.points,q.point);
        if(otherHit&&otherHit.d<width-.25&&!joins.some(j=>Math.abs(rs-j.rs)<=j.reach&&Math.abs(otherHit.s-j.os)<=j.reach))
          return 'Road corridors overlap away from the junction.';
      }
    }
  }
  for(const {route,cuts:oc} of changed.values()){
    if(oc.some(c=>c.s>EPS&&c.s<route.total-EPS)&&doc.parcels.some(p=>p.accessEdgeId===route.edge.id))
      return 'Resolve attached parcels before splitting road '+route.edge.id+'.';
    err=applyCuts(s,route,oc,false);if(err)return err;
  }
  err=applyCuts(s,r,cuts,true);if(err)return err;
  const all=[...s.edges.values()].map(e=>roadRoute(e)!);
  if(s.edges.size>(doc.originalSource?256:MAX_ROADS)||all.reduce((n,r)=>n+r.points.length,0)>MAX_POINTS||all.reduce((n,r)=>n+r.total,0)>MAX_METRES)return 'Road editing budget reached; use shorter roads for now.';
  return null;
}
function validateJunctions(doc:CityDocument,s:Scratch,lookup?:FootprintLookup){
  const before=new Map<string,string[]>(),after=new Map<string,RoadEdge[]>();
  for(const e of doc.roadEdges)for(const id of [e.from,e.to]){
    const signature=e.id+':'+e.profile+':'+e.grade;
    const list=before.get(id);if(list)list.push(signature);else before.set(id,[signature]);
  }
  for(const e of s.edges.values())for(const id of [e.from,e.to]){
    const list=after.get(id);if(list)list.push(e);else after.set(id,[e]);
  }
  for(const [id,edges] of after){
    if(edges.length<2)continue;
    const signature=edges.map(e=>e.id+':'+e.profile+':'+e.grade).sort().join('|');
    if(signature===(before.get(id)??[]).sort().join('|')&&same(s.nodes.get(id)!.point,doc.roadNodes.find(n=>n.id===id)!.point))continue;
    const node=s.nodes.get(id)!;
    const radius=Math.max(...edges.map(e=>roadHalf(roadProfile(e.profile)!)))+1;
    const g=ground(doc,node.point),maxGrade=edges.some(e=>roadRoute(e)!.profile.bridge)?BRIDGE_MAX_GRADE:GROUND_MAX_GRADE;
    if(g.surface==='water')return 'Junction needs dry ground.';
    const previous=doc.roadNodes.find(n=>n.id===id),oldArms=doc.roadEdges.filter(e=>e.from===id||e.to===id);
    const previousRadius=oldArms.length>1?Math.max(...oldArms.map(e=>roadHalf(roadProfile(e.profile)!)))+1:0;
    for(const object of doc.placements){
      if(object.origin==='generated'&&object.role==='road-fixture')continue;
      const footprint=footprintRadius(object,lookup);if(footprint===null)continue; // route protection handles unknown footprints
      const clearance=distance(node.point,object.point)-radius-footprint;
      const prior=previous&&previousRadius?distance(previous.point,object.point)-previousRadius-footprint:Infinity;
      if(clearance<.2&&(prior>=.2||clearance<prior-.005))return 'Protected object at junction: '+object.assetId;
    }
    for(let i=0;i<16;i++){
      const a=i*Math.PI/8,p={x:node.point.x+Math.cos(a)*radius,z:node.point.z+Math.sin(a)*radius},sample=ground(doc,p);
      if(sample.surface==='water'||Math.abs(sample.y-g.y)>radius*maxGrade)return 'Junction needs a wider dry area with a gentler slope.';
    }
  }
  return null;
}
function cleanupNodes(s:Scratch){
  const used=new Set([...s.edges.values()].flatMap(e=>[e.from,e.to]));for(const id of s.nodes.keys())if(!used.has(id))s.nodes.delete(id);
}
const hash=(value:string)=>{let h=2166136261;for(let i=0;i<value.length;i++)h=Math.imul(h^value.charCodeAt(i),16777619);return (h>>>0).toString(36);};
/** A signal is eligible only for a simple junction with two conflicting
 * incoming approach groups and an avenue. Use the existing fixed-step/all-red
 * policy, oriented to the dominant road rather than world axes. */
export function citySignalPlan(edges:readonly RoadEdge[],nodes:readonly RoadNode[]){
  const result=new Map<string,Map<string,SignalMovement>>();
  for(const node of nodes){
    if(node.originalSignal===false)continue;
    const members=edges.flatMap(edge=>{
      const r=roadRoute(edge);if(!r||r.profile.bridge||r.profile.forward+r.profile.backward===0)return [];
      const from=edge.from===node.id,to=edge.to===node.id;if(!from&&!to)return [];
      const incoming=from?r.profile.backward>0:r.profile.forward>0;
      const a=from?r.points[0]!:r.points.at(-1)!,b=from?r.points[1]!:r.points.at(-2)!,d=distance(a,b)||1;
      return [{edge,r,toward:{x:(a.x-b.x)/d,z:(a.z-b.z)/d},incoming}];
    });
    if(members.length<3||members.length>4||members.some(m=>m.r.profile.id==='roundabout'))continue;
    const major=[...members].sort((a,b)=>(b.r.profile.forward+b.r.profile.backward)-(a.r.profile.forward+a.r.profile.backward))[0]!;
    if(major.r.profile.forward+major.r.profile.backward<4)continue;
    const groups=new Map<string,SignalMovement>();
    const vectors:{main:Point[];side:Point[]}={main:[],side:[]};
    for(const m of members){
      const dot=Math.abs(m.toward.x*major.toward.x+m.toward.z*major.toward.z);
      const group=dot>=.707?'main':'side';vectors[group].push(m.toward);
      if(m.incoming)groups.set(m.edge.id,group);
    }
    const opposite=(a:Point[])=>a.length<=1||a.length===2&&a[0]!.x*a[1]!.x+a[0]!.z*a[1]!.z<-.65;
    if(!opposite(vectors.main)||!opposite(vectors.side)||![...groups.values()].includes('main')||![...groups.values()].includes('side'))continue;
    if(vectors.main.some(a=>vectors.side.some(b=>Math.abs(a.x*b.x+a.z*b.z)>.65)))continue;
    result.set(node.id,groups);
  }
  return result;
}
export function createCitySignalControl(doc:CityDocument){const view=joinedRoadView(doc);return createSignalControl([...citySignalPlan(view.roadEdges,view.roadNodes).keys()]);}
export function roadFurniture(doc:CityDocument,edges:readonly RoadEdge[],nodes:readonly RoadNode[]):Placement[]{
  const omissions=new Set(doc.roadFurnitureSuppressions??[]),manual=doc.placements.filter(p=>p.origin!=='generated'||p.role!=='road-fixture'),out:Placement[]=[];
  const junctions=new Map<string,RoadEdge[]>(),signalPlan=citySignalPlan(edges,nodes);
  for(const e of edges)for(const id of [e.from,e.to]){const a=junctions.get(id);if(a)a.push(e);else junctions.set(id,[e]);}
  function add(owner:string,station:string,assetId:string,point:Point,yaw:number){
    const id='roadfx-'+hash(owner)+'-'+station;
    if(doc.spawn&&distance(doc.spawn,point)<2.5||omissions.has(id)||manual.some(p=>p.id===id)||out.some(p=>p.id===id)||manual.some(p=>distance(p.point,point)<2.5)||out.some(p=>distance(p.point,point)<1.5)||ground(doc,point).surface==='water')return;
    if(edges.some(e=>{const r=roadRoute(e);return r&&project(r.points,point)!.d<carriageHalf(r.profile)+.15;}))return;
    out.push({id,assetId,point,yaw,scale:1,origin:'generated',parcelId:null,role:'road-fixture'});
  }
  for(const e of edges){
    const r=roadRoute(e);if(!r?.profile.lamps||r.profile.sidewalk<=0)continue;
    for(let s=12;s<r.total-10;s+=24){
      const a=along(r.points,r.at,s),sign=Math.floor(s/24)%2===0?1:-1;
      const pt=offset(a.point,a.dx,a.dz,sign*(roadHalf(r.profile)-.38));
      add(e.id,'lamp-'+Math.round(s),'cobra-head-street-light-3e25b8',pt,Math.atan2(a.dx,a.dz)+(sign===1?Math.PI/2:-Math.PI/2));
    }
  }
  for(const n of nodes){
    const connected=(junctions.get(n.id)??[]).filter(e=>roadRoute(e)?.profile.forward);
    if(connected.length<3)continue;
    const signal=signalPlan.get(n.id);
    const circle=connected.some(e=>e.profile==='roundabout');
    for(const edge of connected){
      const r=roadRoute(edge)!;if(r.profile.id.startsWith('original-')||r.profile.id==='roundabout'||r.profile.sidewalk<=0||r.profile.bridge||(signal&&!signal.has(edge.id))||(circle&&!(edge.to===n.id?r.profile.forward:r.profile.backward)))continue;
      const from=edge.from===n.id,a=along(r.points,r.at,from?Math.min(r.total*.35,roadHalf(r.profile)+3):Math.max(r.total*.65,r.total-roadHalf(r.profile)-3));
      const sign=from?-1:1,pt=offset(a.point,a.dx,a.dz,sign*(roadHalf(r.profile)-.35));
      add(n.id,'j-'+hash(edge.id),signal?'traffic-light-5e5ae6':'street-sign-post-c621b4',pt,Math.atan2(a.dx,a.dz)+(from?Math.PI:0));
    }
  }
  return out;
}
/** Keep suppressed lamp stations suppressed on the correct new fragment
 * after a split. Preserve the prior key too (undo and repeated edits).
 * Only match a newly minted fragment lying entirely on the old centreline. */
function remapSplitFurniture(doc:CityDocument,edges:RoadEdge[]){
  const oldKeys=doc.roadFurnitureSuppressions??[],keys=new Set(oldKeys),oldIds=new Set(doc.roadEdges.map(e=>e.id));
  if(!oldKeys.length)return [];
  for(const old of doc.roadEdges){
    const r=roadRoute(old),retained=edges.find(e=>e.id===old.id);
    if(!r||!retained||roadRoute(retained)!.total>=r.total-EPS)continue;
    const fragments=edges.filter(e=>!oldIds.has(e.id)&&e.profile===old.profile&&e.grade===old.grade&&edgePath(e).every(q=>(project(r.points,q)?.d??Infinity)<.015));
    if(!fragments.length)continue;
    for(const key of oldKeys){
      const prefix='roadfx-'+hash(old.id)+'-lamp-';if(!key.startsWith(prefix))continue;
      const station=Number(key.slice(prefix.length));if(!Number.isFinite(station)||station<roadRoute(retained)!.total-10)continue;
      let best:{id:string;d:number}|undefined;
      for(const edge of fragments){const f=roadRoute(edge)!;for(let s=12;s<f.total-10;s+=24){
        const at=project(r.points,along(f.points,f.at,s).point)?.s??Infinity,d=Math.abs(station-at);
        if(d<=12&&(!best||d<best.d))best={id:'roadfx-'+hash(edge.id)+'-lamp-'+Math.round(s),d};
      }}
      if(best)keys.add(best.id);
    }
  }
  return [...keys];
}
function diff(doc:CityDocument,s:Scratch):CityOp[]{
  cleanupNodes(s);const ops:CityOp[]=[];
  const diffList=<T extends {id:string}>(before:readonly T[],after:Map<string,T>,make:(id:string,value:T|null)=>CityOp)=>{
    const old=new Map(before.map(x=>[x.id,x]));
    for(const [id,value] of after)if(JSON.stringify(old.get(id))!==JSON.stringify(value))ops.push(make(id,value));
    for(const [id] of old)if(!after.has(id))ops.push(make(id,null));
  };
  diffList(doc.roadNodes,s.nodes,(id,value)=>({kind:'roadNode',id,value}));
  diffList(doc.roadEdges,s.edges,(id,value)=>({kind:'roadEdge',id,value}));
  const suppressions=remapSplitFurniture(doc,[...s.edges.values()]);
  if(suppressions.length!==(doc.roadFurnitureSuppressions??[]).length)ops.push({kind:'roadFurniture',value:suppressions});
  const furniture=roadFurniture({...doc,roadFurnitureSuppressions:suppressions},[...s.edges.values()],[...s.nodes.values()]);
  diffList(doc.placements.filter(p=>p.origin==='generated'&&p.role==='road-fixture'),new Map(furniture.map(p=>[p.id,p])),(id,value)=>({kind:'placement',id,value}));
  return ops;
}
function fail(doc:CityDocument,error:string):RoadPlan{return {error,ops:[],nextId:doc.nextId,edges:[]};}
// Only same-grade interior intersections may split an existing edge.
export function roadSplitTargets(doc:CityDocument,paths:Point[][],profileId:string){
  const found=new Set<string>(),profile=roadProfile(profileId);
  if(!profile||profile.bridge||!doc.parcels.length)return found;
  for(const edge of doc.roadEdges){
    if(!doc.parcels.some(p=>p.accessEdgeId===edge.id))continue;
    const r=roadRoute(edge);if(!r||r.profile.bridge)continue;
    if(paths.some(path=>path.some((p,i)=>i>0&&r.points.some((q,j)=>{
      if(j===0)return false;const hit=intersection(path[i-1]!,p,r.points[j-1]!,q);
      if(!hit||hit.overlap)return false;
      const station=r.at[j-1]!+hit.u*(r.at[j]!-r.at[j-1]!);
      return station>EPS&&station<r.total-EPS;
    }))))found.add(edge.id);
  }
  return found;
}
export function planRoads(doc:CityDocument,paths:Point[][],profileId:string,lookup?:FootprintLookup,previewOnly=false):RoadPlan{
  const limit=supportedSize(doc),p=roadProfile(profileId);if(limit||!p)return fail(doc,limit??'Unknown road type.');
  if(!paths.length||paths.length>18)return fail(doc,'Draw a larger grid or shorter road.');
  const s=scratch(doc);
  for(const points of paths){
    if(points.length<2||points.some(q=>!Number.isFinite(q.x)||!Number.isFinite(q.z)))return fail(doc,'Invalid centreline.');
    const err=addOne(doc,s,points,p,lookup);if(err)return fail(doc,err);
  }
  const junctionError=validateJunctions(doc,s,lookup);if(junctionError)return fail(doc,junctionError);
  return {ops:previewOnly?[]:diff(doc,s),nextId:s.nextId,error:null,edges:[...s.edges.values()]};
}
export function planUpgrade(doc:CityDocument,id:string,profileId:string,reverse:boolean,lookup?:FootprintLookup,previewOnly=false):RoadPlan{
  const limit=supportedSize(doc),old=doc.roadEdges.find(e=>e.id===id),p=roadProfile(profileId);
  if(limit||!old||!p)return fail(doc,limit??'Select an existing road.');
  const before=roadRoute(old)!;
  if(old.profile==='roundabout')return fail(doc,'Edit approaches or remove the whole roundabout; keep circulation one-way.');
  if(before.profile.bridge!==p.bridge)return fail(doc,'Bridge and ground upgrades cannot change the vertical connection.');
  const edge:RoadEdge={...old,profile:p.id,points:reverse?[...before.points].reverse():before.points,geometry:'polyline',
    from:reverse?old.to:old.from,to:reverse?old.from:old.to};
  const r=roadRoute(edge)!;
  const expands=roadHalf(r.profile)>roadHalf(before.profile)+EPS||carriageHalf(r.profile)>carriageHalf(before.profile)+EPS;
  const err=validateRoute(doc,r)??(expands||!r.profile.frontage?protect(doc,r,lookup,id):null);if(err)return fail(doc,err);
  for(const other of doc.roadEdges)if(other.id!==id){
    const o=roadRoute(other)!;let intersect=false,min=Infinity;
    for(let i=1;i<r.points.length;i++)for(let j=1;j<o.points.length;j++){
      const a=r.points[i-1]!,b=r.points[i]!,c=o.points[j-1]!,d=o.points[j]!;
      const hit=intersection(a,b,c,d);
      if(hit){
        intersect=true;
        if(r.profile.bridge!==o.profile.bridge){
          const rs=r.at[i-1]!+hit.t*(r.at[i]!-r.at[i-1]!),os=o.at[j-1]!+hit.u*(o.at[j]!-o.at[j-1]!);
          const bs=r.profile.bridge?rs:os,bridge=r.profile.bridge?r:o;
          if(bs>EPS&&bridge.total-bs>EPS&&!crossingClearance(doc,bridge,bs,r.profile.bridge?o:r,hit.angle))return fail(doc,'Upgrade would reduce bridge clearance.');
        }
      }else min=Math.min(min,segmentDistance(a,b,c,d));
    }
    if(!intersect&&min<roadHalf(r.profile)+roadHalf(o.profile)-.1)return fail(doc,'Upgrade would overlap another road.');
  }
  const s=scratch(doc);s.edges.set(id,edge);
  const junctionError=validateJunctions(doc,s,lookup);if(junctionError)return fail(doc,junctionError);
  return {ops:previewOnly?[]:diff(doc,s),nextId:s.nextId,error:null,edges:[...s.edges.values()]};
}
/** Handle identity is independent of screen zoom. Interior handles act on
 * sampled centreline bends; endpoints always move their shared junction. */
export type RoadHandle={id:string;point:Point;edgeId:string;index:number;nodeId?:string};
export function roadHandles(doc:CityDocument,id:string):RoadHandle[]{
  const e=doc.roadEdges.find(r=>r.id===id);if(!e||!roadSupported(e)||e.profile==='roundabout')return [];
  const path=edgePath(e),nodes=new Map(doc.roadNodes.map(n=>[n.id,n]));
  // Bound the density of handles while keeping endpoints and even a small
  // curve's centre selectable. Polyline detail is retained on edit.
  const count=Math.min(9,path.length-2),indices=new Set(Array.from({length:count},(_,i)=>Math.floor((i+1)*(path.length-1)/(count+1))));
  indices.add(Math.floor(path.length/2));
  if(path.length===2)return [{id:e.from,point:path[0]!,edgeId:id,index:0,nodeId:e.from},{id:id+'@mid',point:mix(path[0]!,path[1]!,.5),edgeId:id,index:.5},{id:e.to,point:path[1]!,edgeId:id,index:1,nodeId:e.to}];
  return path.flatMap((point,index)=>{
    const nodeId=index===0?e.from:index===path.length-1?e.to:undefined;
    if(nodeId)return [{id:nodeId,point:nodes.get(nodeId)?.point??point,edgeId:id,index,nodeId}];
    return indices.has(index)?[{id:id+'@'+index,point,edgeId:id,index}]:[];
  });
}
function editPair(doc:CityDocument,r:Route,o:Route):string|null{
  const width=roadHalf(r.profile)+roadHalf(o.profile);
  const joins:{rs:number;os:number;reach:number}[]=[];
  for(let i=1;i<r.points.length;i++)for(let j=1;j<o.points.length;j++){
    const a=r.points[i-1]!,b=r.points[i]!,c=o.points[j-1]!,d=o.points[j]!;
    if(Math.max(a.x,b.x)+width<Math.min(c.x,d.x)||Math.max(c.x,d.x)+width<Math.min(a.x,b.x)||
       Math.max(a.z,b.z)+width<Math.min(c.z,d.z)||Math.max(c.z,d.z)+width<Math.min(a.z,b.z))continue;
    const hit=intersection(a,b,c,d);
    if(!hit)continue;
    if(hit.overlap)return 'Roads would overlap.';
    const rs=r.at[i-1]!+hit.t*(r.at[i]!-r.at[i-1]!),os=o.at[j-1]!+hit.u*(o.at[j]!-o.at[j-1]!);
    const rn=rs<EPS?r.edge.from:r.total-rs<EPS?r.edge.to:null,on=os<EPS?o.edge.from:o.total-os<EPS?o.edge.to:null;
    if(!rn||rn!==on){
      if(r.profile.bridge!==o.profile.bridge&&crossingClearance(doc,r.profile.bridge?r:o,r.profile.bridge?rs:os,r.profile.bridge?o:r,hit.angle)){
        joins.push({rs,os,reach:width/Math.max(.35,Math.sin(hit.angle))+3});continue;
      }
      return 'New crossing requires a separate road connection.';
    }
    if((r.profile.id==='roundabout')!==(o.profile.id==='roundabout')){
      const circle=r.profile.id==='roundabout'?r:o,approach=circle===r?o:r;
      const circleStart=circle.edge.from===rn,approachStart=approach.edge.from===rn;
      const u=circleStart?circle.points[0]!:circle.points.at(-2)!,v=circleStart?circle.points[1]!:circle.points.at(-1)!;
      const q=approachStart?approach.points[1]!:approach.points.at(-2)!;
      if(cross(v.x-u.x,v.z-u.z,q.x-hit.point.x,q.z-hit.point.z)<=EPS)return 'Approach the roundabout from outside the circle.';
    }
    joins.push({rs,os,reach:width/Math.max(.35,Math.sin(hit.angle))+3});
  }
  // Existing shared endpoint joins may overlap within their junction apron;
  // no new near-parallel corridor conflicts farther from it.
  for(const [a,b,reverse] of [[r,o,false],[o,r,true]] as const){
    const sample=sampledPath(a.points,1.5),at=lengths(sample);
    for(let i=0;i<sample.length;i++){
      const q=project(b.points,sample[i]!);if(!q||q.d>=width-.1)continue;
      const rs=reverse?q.s:at[i]!,os=reverse?at[i]!:q.s;
      if(!joins.some(j=>Math.abs(rs-j.rs)<=j.reach&&Math.abs(os-j.os)<=j.reach))return 'Road corridors overlap away from the junction.';
    }
  }
  return null;
}
export function planMoveRoadHandle(doc:CityDocument,handle:RoadHandle,target:Point,lookup?:FootprintLookup,previewOnly=false):RoadPlan{
  const limit=supportedSize(doc);if(limit)return fail(doc,limit);
  if(!Number.isFinite(target.x)||!Number.isFinite(target.z))return fail(doc,'Invalid handle position.');
  const current=roadHandles(doc,handle.edgeId).find(h=>h.id===handle.id);
  if(!current)return fail(doc,'Select a road handle.');
  if(same(current.point,target))return {ops:[],nextId:doc.nextId,error:null,edges:doc.roadEdges};
  const s=scratch(doc),changed=new Set<string>();
  if(current.nodeId){
    const n=s.nodes.get(current.nodeId)!;s.nodes.set(n.id,{...n,point:target});
    for(const e of s.edges.values())if(e.from===n.id||e.to===n.id){
      if(e.profile==='roundabout')return fail(doc,'Roundabout entry junctions are fixed to the circle.');
      const points=[...edgePath(e)];if(e.from===n.id)points[0]=target;if(e.to===n.id)points[points.length-1]=target;
      s.edges.set(e.id,{...e,points,geometry:'polyline'});changed.add(e.id);
    }
  }else{
    const e=s.edges.get(current.edgeId)!,points=[...edgePath(e)];
    const index=current.index===.5?1:current.index;if(current.index===.5)points.splice(1,0,current.point);
    const at=lengths(points);
    // Distribute displacement over adjacent samples instead of introducing a
    // sharp kink into a previously sampled curve. Endpoints remain fixed.
    const station=at[index]!,reach=Math.min(32,Math.max(8,at.at(-1)!*.35));
    for(let i=1;i<points.length-1;i++){
      const w=Math.max(0,1-Math.abs(at[i]!-station)/reach),smooth=w*w*(3-2*w);
      points[i]={x:points[i]!.x+(target.x-current.point.x)*smooth,z:points[i]!.z+(target.z-current.point.z)*smooth};
    }
    s.edges.set(e.id,{...e,points,geometry:'polyline'});changed.add(e.id);
  }
  const invalid=(error:string)=>({...fail(doc,error),edges:[...s.edges.values()]});
  for(const id of changed){
    const edge=s.edges.get(id)!;
    edge.points[0]=s.nodes.get(edge.from)!.point;edge.points[edge.points.length-1]=s.nodes.get(edge.to)!.point;
    const r=roadRoute(s.edges.get(id)!)!,err=validateRoute(doc,r)??protect(doc,r,lookup,id);
    if(err)return invalid(err);
    for(const o of s.edges.values())if(o.id!==id){
      const error=editPair(doc,r,roadRoute(o)!);if(error)return invalid(error);
    }
  }
  const junctionError=validateJunctions(doc,s,lookup);if(junctionError)return invalid(junctionError);
  const updated={...doc,roadNodes:[...s.nodes.values()],roadEdges:[...s.edges.values()]};
  const budget=supportedSize(updated);if(budget)return fail(doc,budget);
  return {ops:previewOnly?[]:diff(doc,s),nextId:s.nextId,error:null,edges:updated.roadEdges};
}
/** Four exact shared endpoints form a counter-clockwise ring (X/Z plane
 * viewed from above). Each arc is an ordinary directed road edge. */
export function roundaboutPaths(center:Point,radius:number):Point[][]{
  const r=Math.max(12,Math.min(48,radius)),nodes=[{x:center.x+r,z:center.z},{x:center.x,z:center.z-r},{x:center.x-r,z:center.z},{x:center.x,z:center.z+r}];
  const count=Math.max(8,Math.ceil(r*Math.PI/2/2.5));
  return nodes.map((p,i)=>[p,...Array.from({length:count-1},(_,j)=>{
    const a=-(i+(j+1)/count)*Math.PI/2;return {x:center.x+r*Math.cos(a),z:center.z+r*Math.sin(a)};
  }),nodes[(i+1)%4]!]);
}
export function planRoundabout(doc:CityDocument,center:Point,radius:number,lookup?:FootprintLookup,previewOnly=false):RoadPlan{
  if(!Number.isFinite(radius)||radius<12||radius>48)return fail(doc,'Choose a radius between 12 and 48 m.');
  const paths=roundaboutPaths(center,radius);
  for(const edge of doc.roadEdges){
    const r=roadRoute(edge);if(!r)continue;
    for(const arc of paths)for(let i=1;i<arc.length;i++)for(let j=1;j<r.points.length;j++){
      const hit=intersection(arc[i-1]!,arc[i]!,r.points[j-1]!,r.points[j]!);
      if(hit&&(hit.overlap||![arc[0]!,arc.at(-1)!].some(p=>same(p,hit.point))||![r.points[0]!,r.points.at(-1)!].some(p=>same(p,hit.point))))return fail(doc,'Build the ring on clear land, then connect approaches to its edge.');
    }
  }
  return planRoads(doc,paths,'roundabout',lookup,previewOnly);
}
export function roundaboutComponent(doc:CityDocument,id:string){
  const ring=new Set([id]);let added=true;
  while(added){added=false;for(const e of doc.roadEdges)if(e.profile==='roundabout'&&!ring.has(e.id)&&doc.roadEdges.some(r=>ring.has(r.id)&&(r.from===e.from||r.from===e.to||r.to===e.from||r.to===e.to))){ring.add(e.id);added=true;}}
  return ring;
}
export function planRemoveRoad(doc:CityDocument,id:string):RoadPlan{
  if(!doc.roadEdges.some(e=>e.id===id))return fail(doc,'Select a road.');
  if(doc.parcels.some(p=>p.accessEdgeId===id))return fail(doc,'Resolve attached parcels before removing this road.');
  const s=scratch(doc);
  const edge=s.edges.get(id)!;
  if(edge.profile==='roundabout'){
    const ring=roundaboutComponent(doc,id);
    if(doc.parcels.some(p=>p.accessEdgeId&&ring.has(p.accessEdgeId)))return fail(doc,'Resolve attached parcels before removing the roundabout.');
    for(const key of ring)s.edges.delete(key);
  }else s.edges.delete(id);
  return {ops:diff(doc,s),nextId:s.nextId,error:null,edges:[...s.edges.values()]};
}
export function suppressRoadFurniture(doc:CityDocument,p:Placement):CityOp[]{
  return [{kind:'placement',id:p.id,value:null},{kind:'roadFurniture',value:[...new Set([...(doc.roadFurnitureSuppressions??[]),p.id])]}];
}
/** Imported v1 roads were independent splines, with coincident/crossing
 * geometry but no shared node IDs. Derive a joined view without altering the
 * source document or losing legacy sandbox round-trip. New canonical roads
 * already have the same endpoints; their IDs and geometry remain unchanged. */
export function joinedRoadView(doc:CityDocument):CityDocument{
  const routes=doc.roadEdges.map(roadRoute).filter((r):r is Route=>!!r);
  const known=new Map<string,RoadNode>(),nodes=new Map<string,RoadNode>();
  const coordinate=(p:Point)=>Math.round(p.x*10000)+':'+Math.round(p.z*10000);
  for(const n of doc.roadNodes)if(n.grade===0){const k=coordinate(n.point);if(!known.has(k)){known.set(k,n);nodes.set(n.id,n);}}
  const join=(p:Point)=>{
    const k=coordinate(p);let n=known.get(k);if(!n){n={id:'virtual-junction-'+hash(k),point:p,grade:0};known.set(k,n);nodes.set(n.id,n);}return n;
  };
  const sets=new Map<string,Cut[]>();
  for(const r of routes){const a=join(r.points[0]!),b=join(r.points.at(-1)!);sets.set(r.edge.id,cutsFor(r,a.id,b.id));}
  // Bounded by the authoring/preview budget, exact same-grade geometric
  // intersections; bridges never split mid-span.
  for(let i=0;i<routes.length;i++)for(let j=i+1;j<routes.length;j++){
    const a=routes[i]!,b=routes[j]!;if(a.profile.bridge||b.profile.bridge)continue;
    for(let x=1;x<a.points.length;x++)for(let z=1;z<b.points.length;z++){
      const p=a.points[x-1]!,q=a.points[x]!,u=b.points[z-1]!,v=b.points[z]!;
      if(Math.max(p.x,q.x)<Math.min(u.x,v.x)-EPS||Math.max(u.x,v.x)<Math.min(p.x,q.x)-EPS||Math.max(p.z,q.z)<Math.min(u.z,v.z)-EPS||Math.max(u.z,v.z)<Math.min(p.z,q.z)-EPS)continue;
      const hit=intersection(p,q,u,v);if(!hit||hit.overlap)continue;
      const node=join(hit.point),as=a.at[x-1]!+hit.t*(a.at[x]!-a.at[x-1]!),bs=b.at[z-1]!+hit.u*(b.at[z]!-b.at[z-1]!);
      sets.get(a.edge.id)!.push({s:as,point:node.point,node:node.id});sets.get(b.edge.id)!.push({s:bs,point:node.point,node:node.id});
    }
  }
  const edges:RoadEdge[]=[];
  for(const r of routes){
    const cuts=sets.get(r.edge.id)!.sort((a,b)=>a.s-b.s),unique:Cut[]=[];
    for(const c of cuts)if(!unique.length||c.s-unique.at(-1)!.s>.001)unique.push(c);
    if(unique.length===2&&unique[0]!.node===r.edge.from&&unique[1]!.node===r.edge.to){edges.push(r.edge);continue;}
    for(let i=1;i<unique.length;i++){
      const a=unique[i-1]!,b=unique[i]!;
      edges.push({...r.edge,id:i===1?r.edge.id:r.edge.id+':virtual-'+i,from:a.node,to:b.node,points:piece(r,a,b),geometry:'polyline'});
    }
  }
  const used=new Set(edges.flatMap(e=>[e.from,e.to]));return {...doc,roadNodes:[...nodes.values()].filter(n=>used.has(n.id)),roadEdges:edges};
}
export type CityLane={id:string;edgeId:string;from:string;to:string;points:Point[];speed:number;direction:1|-1};
export function cityLaneGraph(source:CityDocument){
  const doc=joinedRoadView(source);
  const lanes:CityLane[]=[],foot:CityLane[]=[];
  for(const e of doc.roadEdges){
    const r=roadRoute(e);if(!r)continue;
    const p=r.profile,path=sampledPath(r.points,3),width=carriageHalf(p);
    for(const dir of [1,-1] as const){
      const count=dir===1?p.forward:p.backward;
      for(let n=0;n<count;n++){
        const side=p.originalLaneCenters?dir*p.originalLaneCenters[n]!:dir===1?width-(n+.5)*p.laneWidth:-width+(n+.5)*p.laneWidth;
        const points=path.map((pt,i)=>{const a=path[Math.max(0,i-1)]!,b=path[Math.min(path.length-1,i+1)]!,d=distance(a,b)||1;return offset(pt,(b.x-a.x)/d,(b.z-a.z)/d,side);});
        lanes.push({id:e.id+':'+dir+':'+n,edgeId:e.id,from:dir===1?e.from:e.to,to:dir===1?e.to:e.from,points:dir===1?points:points.reverse(),speed:p.speed,direction:dir});
      }
      if(p.sidewalk>0||p.forward+p.backward===0){
        const pts=path.map((pt,i)=>{const a=path[Math.max(0,i-1)]!,b=path[Math.min(path.length-1,i+1)]!,d=distance(a,b)||1;return offset(pt,(b.x-a.x)/d,(b.z-a.z)/d,p.sidewalk>0?dir*(width+p.sidewalk*.5):0);});
        foot.push({id:e.id+':foot:'+dir,edgeId:e.id,from:dir===1?e.from:e.to,to:dir===1?e.to:e.from,points:dir===1?pts:pts.reverse(),speed:5,direction:dir});
      }
    }
  }
  const outgoing=indexOutgoing(lanes,l=>l.from),walking=indexOutgoing(foot,l=>l.from);
  const circulating=new Set(doc.roadEdges.filter(e=>e.profile==='roundabout').map(e=>e.id));
  const entries=new Set(lanes.filter(l=>!circulating.has(l.edgeId)&&(outgoing.get(l.to)??[]).some(n=>circulating.has(n.edgeId))).map(l=>l.id));
  const next=new Map(lanes.map(l=>[l.id,(outgoing.get(l.to)??[]).filter(n=>entries.has(l.id)?circulating.has(n.edgeId):n.edgeId!==l.edgeId||(outgoing.get(l.to)??[]).every(x=>x.edgeId===l.edgeId))]));
  const signalPlan=citySignalPlan(doc.roadEdges,doc.roadNodes),signals=new Set(signalPlan.keys());
  const gates=lanes.flatMap(l=>{const movement=signalPlan.get(l.to)?.get(l.edgeId);return movement?[{lane:l.id,junction:l.to,movement}]:[];});
  const turns=lanes.flatMap(l=>(next.get(l.id)??[]).map(n=>{
    const a=l.points.at(-1)!,b=n.points[0]!;
    // Connector control is the approach/exit line intersection, not
    // the node: a straight movement (a == b) must stay straight
    // instead of detouring toward the node centre across the
    // crossing lanes, and a turn sweeps its own corner.
    const unit=(p:Point,q:Point)=>{const d=distance(p,q)||1;
      return {x:(q.x-p.x)/d,z:(q.z-p.z)/d};};
    const u=unit(l.points.at(-2)!,a),v=unit(b,n.points[1]!);
    const cross=u.x*v.z-u.z*v.x;
    const control=Math.abs(cross)<.1?mix(a,b,.5):(()=>{
      const t=((b.x-a.x)*v.z-(b.z-a.z)*v.x)/cross;
      return {x:a.x+u.x*t,z:a.z+u.z*t};
    })();
    return {id:l.id+'>'+n.id,from:l.id,to:n.id,node:l.to,points:[a,mix(mix(a,control,.5),mix(control,b,.5),.5),b]};
  }));
  return {lanes,foot,next,walking,signals,gates,turns,circulating,entries};
}
