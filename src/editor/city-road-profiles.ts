import type { RoadEdge } from './city.ts';
import { sampleRoad } from './roads.ts';
import type { Point } from '../world/island.ts';

export type RoadProfile = {
  id:string; label:string; forward:number; backward:number; laneWidth:number;
  sidewalk:number; speed:number; material:'asphalt'|'dirt'|'concrete';
  frontage:boolean; lamps:boolean; markings:boolean; bridge:boolean; originalLaneCenters?:readonly number[]; originalMedian?:boolean;
};
const profile=(id:string,label:string,forward:number,backward:number,laneWidth:number,sidewalk:number,
  speed:number,material:RoadProfile['material'],frontage:boolean,lamps:boolean,bridge=false):RoadProfile=>
  Object.freeze({id,label,forward,backward,laneWidth,sidewalk,speed,material,frontage,lamps,markings:material==='asphalt',bridge});
export const ROAD_PROFILES:readonly RoadProfile[]=Object.freeze([
  profile('local','Local street',1,1,3,1.5,40,'asphalt',true,true),
  profile('one-way','One-way street',1,0,3.5,1.5,40,'asphalt',true,true),
  profile('one-way-two','One-way 2 lanes',2,0,3,1.5,50,'asphalt',true,true),
  profile('avenue','4-lane avenue',2,2,3.25,2,60,'asphalt',true,true),
  profile('avenue-one-way','One-way avenue',4,0,3.25,2,60,'asphalt',true,true),
  profile('gravel','Gravel road',1,1,2.7,0,25,'dirt',true,false),
  profile('path','Pedestrian path',0,0,3,0,0,'concrete',false,false),
  profile('bridge','Bridge',1,1,3.25,1.25,40,'asphalt',false,false,true),
]);
const profiles=new Map(ROAD_PROFILES.map(p=>[p.id,p]));
// Circulation has its own persistent profile, not a generic one-way street.
profiles.set('roundabout',profile('roundabout','Roundabout',1,0,4.5,1.25,25,'asphalt',false,false));
// Preserve F075 authored widths exactly; upgraded/split legacy edges may
// carry sampled geometry but retain their profile until explicitly changed.
profiles.set('main',profile('main','Legacy main road',1,1,5,0,50,'asphalt',true,true));
profiles.set('side',profile('side','Legacy side street',1,1,3,0,35,'asphalt',true,true));
for (const p of [
  {...profile('original-boulevard','Original boulevard',2,2,5.5,1.65,60,'asphalt',true,false),originalLaneCenters:[6.15,1.65]},
  {...profile('original-boulevard-west','Original planted boulevard',2,2,5.5,1.65,60,'asphalt',true,false),originalLaneCenters:[7.275,4.025],originalMedian:true},
  {...profile('original-causeway','Original low causeway',2,2,5.5,0,60,'asphalt',false,false),originalLaneCenters:[6.15,1.65]},
  profile('original-local','Original local street',1,1,3.2,1.65,40,'asphalt',true,false),
  profile('original-outer','Original outer street',1,1,2.7,1.65,40,'asphalt',true,false),
  profile('original-connector','Original connector',1,1,3.05,1.65,40,'asphalt',true,false),
]) profiles.set(p.id,p);
export const roadProfile=(id:string)=>profiles.get(id);
export const carriageHalf=(p:RoadProfile)=>Math.max(1,p.forward+p.backward)*p.laneWidth/2;
export const roadHalf=(p:RoadProfile)=>carriageHalf(p)+p.sidewalk;
export const roadSupported=(e:RoadEdge)=>{const p=roadProfile(e.profile);return !!p&&(p.bridge?e.grade===1&&Number.isFinite(e.deckHeight):e.grade===0);};
export const distance=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.z-b.z);
export const mix=(a:Point,b:Point,t:number):Point=>({x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t});
export function edgePath(e:RoadEdge):Point[]{
  return !e.geometry&&(e.profile==='main'||e.profile==='side')
    ?sampleRoad({kind:e.profile,points:e.points}):e.points;
}
export function lengths(points:readonly Point[]){
  const at=[0];for(let i=1;i<points.length;i++)at.push(at[i-1]!+distance(points[i-1]!,points[i]!));return at;
}
export function along(points:readonly Point[],at:readonly number[],metres:number){
  const n=points.length-1, s=Math.max(0,Math.min(metres,at[n]!));let i=0;
  while(i<n-1&&at[i+1]!<s)i++;
  const a=points[i]!,b=points[i+1]!,span=at[i+1]!-at[i]!,d=span||1;
  return {point:mix(a,b,(s-at[i]!)/d),dx:(b.x-a.x)/d,dz:(b.z-a.z)/d};
}
export function offset(p:Point,dx:number,dz:number,side:number):Point{return {x:p.x-dz*side,z:p.z+dx*side};}
export function project(points:readonly Point[],p:Point){
  let best:{point:Point;d:number;t:number;i:number;s:number;dx:number;dz:number}|undefined,travel=0;
  for(let i=0;i<points.length-1;i++){
    const a=points[i]!,b=points[i+1]!,dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz);
    if(len<1e-8)continue;
    const t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.z-a.z)*dz)/(len*len))),q=mix(a,b,t),d=distance(q,p);
    if(!best||d<best.d)best={point:q,d,t,i,s:travel+t*len,dx:dx/len,dz:dz/len};travel+=len;
  }
  return best;
}
export function sampledPath(points:readonly Point[],step=2){
  const out:Point[]=[points[0]!];
  for(let i=1;i<points.length;i++){const a=points[i-1]!,b=points[i]!,n=Math.max(1,Math.ceil(distance(a,b)/step));
    for(let j=1;j<=n;j++)out.push(mix(a,b,j/n));}
  return out;
}
/** Direct quadratic Bezier sampled for stable split/upgrade geometry. */
export function curvedPath(start:Point,control:Point,end:Point){
  const count=Math.max(4,Math.min(128,Math.ceil((distance(start,control)+distance(control,end))/3)));
  return Array.from({length:count+1},(_,i)=>mix(mix(start,control,i/count),mix(control,end,i/count),i/count));
}
/** Deterministic Douglas-Peucker simplification before smoothing. */
export function simplifyPath(points:readonly Point[],tolerance=.7):Point[]{
  if(points.length<=2)return [...points];
  let max=0,at=0;
  for(let i=1;i<points.length-1;i++){const d=project([points[0]!,points.at(-1)!],points[i]!)?.d??Infinity;if(d>max){max=d;at=i;}}
  if(max<=tolerance)return [points[0]!,points.at(-1)!];
  return [...simplifyPath(points.slice(0,at+1),tolerance).slice(0,-1),...simplifyPath(points.slice(at),tolerance)];
}
