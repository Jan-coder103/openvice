import { samplePedestrianWalks, surfaceAt } from '../world/island.ts';
import type { Bounds, Point } from '../world/island.ts';

export const RESIDENT_CAP = 6;
export type ResidentMotion = 'idle' | 'walk' | 'run';
export type ResidentPose = Point & { yaw: number; motion: ResidentMotion; seconds: number };
export interface ResidentVisual {
  move(pose: ResidentPose): void;
  dispose(): void;
}
export interface ResidentPath {
  readonly id: number;
  readonly points: readonly Point[];
  readonly length: number;
  readonly offsets: readonly number[];
}

const distance = (a: Point, b: Point) => Math.hypot(a.x-b.x,a.z-b.z);
const inside = (p: Point, b: Bounds, margin: number) =>
  p.x>=b.min.x-margin && p.x<=b.max.x+margin && p.z>=b.min.z-margin && p.z<=b.max.z+margin;
const paved = (p: Point) => [[0,0],[.22,0],[-.22,0],[0,.28],[0,-.28]].every(([dx,dz]) =>
  surfaceAt({x:p.x+dx!,z:p.z+dz!})==='concrete');
const midpoint = (a: Point,b: Point): Point => ({x:(a.x+b.x)*.5,z:(a.z+b.z)*.5});
let paths: readonly ResidentPath[] | undefined;

/** Never cross an asphalt gap: each concrete run terminates before the intersection. */
export function getResidentPaths(): readonly ResidentPath[] {
  return paths ??= samplePedestrianWalks().flatMap(strip => {
    const runs: Point[][] = [];
    let run: Point[] = [];
    function close(){
      if(run.length>=24) runs.push(run);
      run=[];
    }
    for(const p of strip){
      const last=run.at(-1);
      if(!paved(p)){close();continue;}
      if(last && !paved(midpoint(last,p))) close();
      run.push(p);
    }
    close();
    return runs;
  }).map((points,id)=>{
    let length=0;
    const offsets=points.map((p,i)=> i ? length+=distance(p,points[i-1]!) : 0);
    return {id,points,offsets,length};
  });
}

export function sampleResident(path: ResidentPath, progress: number, direction: number): Point & {yaw:number} {
  const d=Math.min(path.length,Math.max(0,progress));
  let lo=1, hi=path.offsets.length-1;
  while(lo<hi){
    const mid=(lo+hi)>>>1;
    if(path.offsets[mid]!<d) lo=mid+1; else hi=mid;
  }
  const a=path.points[lo-1]!,b=path.points[lo]!;
  const t=(d-path.offsets[lo-1]!)/(path.offsets[lo]!-path.offsets[lo-1]!);
  return {x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t,yaw:Math.atan2(direction*(b.x-a.x),direction*(b.z-a.z))};
}

type Actor = { id: string; path: ResidentPath; position: ResidentPose; previous: ResidentPose;
  progress: number; direction: number; pauseUntil: number; phase: number; canJog: boolean; visual: ResidentVisual };
type Site = {path: ResidentPath; progress:number; p:Point};
let index: ReadonlyMap<string,readonly Site[]> | undefined;
const cell = (x:number) => Math.floor(x/64);
function makeIndex(){
  const bins=new Map<string,Site[]>();
  for(const path of getResidentPaths()) for(let progress=2;progress<path.length-2;progress+=6){
    const p=sampleResident(path,progress,1), id=cell(p.x)+','+cell(p.z), bin=bins.get(id)??[];
    bin.push({path,progress,p}); bins.set(id,bin);
  }
  return bins;
}

export function createResidents(attach: (id:string)=>ResidentVisual){
  index ??= makeIndex();
  const sites=index, actors=new Map<string,Actor>();
  let serial=0, removed=0, seconds=0, nextSpawn=0;
  function release(actor:Actor){actors.delete(actor.id);actor.visual.dispose();removed++;}
  function blocked(p:Point,hazards:readonly (Point & {radius:number})[],ignore?:Actor){
    return hazards.some(h=>distance(p,h)<h.radius+.48) ||
      [...actors.values()].some(a=>a!==ignore && distance(p,a.position)<1.15);
  }
  return {
    update(player:Point,view:Bounds,hazards:readonly (Point & {radius:number})[],ready:(p:Point)=>boolean){
      for(const actor of actors.values()) if([actor.position,actor.previous].every(p=>
        distance(player,p)>87 && !inside(p,view,10))) release(actor);
      if(actors.size>=RESIDENT_CAP || seconds<nextSpawn) return;
      nextSpawn=seconds+.32;
      const eligible:Site[]=[];
      for(let x=cell(player.x-65);x<=cell(player.x+65);x++) for(let z=cell(player.z-65);z<=cell(player.z+65);z++){
        for(const site of sites.get(x+','+z)??[]){
          const d=distance(player,site.p);
          if(d>65||d<13||inside(site.p,view,2)||!ready(site.p)||blocked(site.p,hazards)) continue;
          if([...actors.values()].some(a=>distance(a.position,site.p)<8 ||
            a.path.id===site.path.id)) continue;
          eligible.push(site);
        }
      }
      const site=eligible.sort((a,b)=>distance(a.p,player)-distance(b.p,player))[0];
      if(!site)return;
      const {path,progress}=site;
      const forward=sampleResident(path,Math.min(path.length,progress+5),1);
      const back=sampleResident(path,Math.max(0,progress-5),-1);
      const direction=distance(forward,player)<distance(back,player)?1:-1;
      const id='resident:'+ ++serial;
      const phase=(serial*3.71)%19;
      const position={...sampleResident(path,progress,direction),motion:'idle' as const,seconds:phase};
      const visual=attach(id); visual.move(position);
      actors.set(id,{id,path,progress,direction,position,previous:position,pauseUntil:0,phase,canJog:serial%3===0,visual});
    },
    step(dt:number,hazards:readonly (Point & {radius:number})[],ready:(point:Point)=>boolean){
      seconds+=dt;
      for(const a of actors.values()){
        a.previous=a.position;
        const onJog=a.canJog && (seconds+a.phase)%19>=14 && (seconds+a.phase)%19<17;
        const speed=onJog?2.45:1.28;
        let progress=Math.min(a.path.length,Math.max(0,a.progress+speed*dt*a.direction));
        if((progress===0||progress===a.path.length) && a.pauseUntil===0){
          a.direction*=-1;
          a.pauseUntil=seconds+.8;
          progress=a.progress;
        }
        let next=sampleResident(a.path,progress,a.direction);
        let motion:ResidentMotion=onJog?'run':'walk';
        if(seconds<a.pauseUntil || !ready(next) || blocked(next,hazards,a)){
          progress=a.progress; next=sampleResident(a.path,progress,a.direction);motion='idle';
        }else a.pauseUntil=0;
        a.progress=progress;
        a.position={...next,motion,seconds:seconds+a.phase};
      }
    },
    render(alpha:number){
      for(const a of actors.values()){
        const {previous:p,position:q}=a;
        a.visual.move({...q,x:p.x+(q.x-p.x)*alpha,z:p.z+(q.z-p.z)*alpha,seconds:p.seconds+(q.seconds-p.seconds)*alpha});
      }
    },
    snapshot(){return {cap:RESIDENT_CAP,spawned:serial,despawned:removed,live:[...actors.values()].map(({id,path,position})=>({id,path:path.id,...position}))};},
    dispose(){for(const actor of actors.values()) release(actor);},
  };
}
