import { civicPlazaRoutineArea, civicVisitWalks, residentRoutineOffset, routineDirection } from '../gameplay/daily-routines.ts';
import type { LightPhase } from '../rendering/day-night.ts';
import type { TrackWalker } from '../rendering/tracks.ts';
import { approachCurbLift, curbHeightAt, PAVEMENT_Y, samplePedestrianWalks, surfaceAt } from '../world/island.ts';
import type { Bounds, Point } from '../world/island.ts';

export const RESIDENT_CAP = 15;
/**
 * F148 shared ambient density policy: day phase, rain and zone
 * density (1..3). Zone density 2 without rain is the original-world
 * baseline (day 15, dawn/dusk 10, night 5); sparse zones and rain
 * thin out, dense zones never exceed the resident cap. Both runtimes
 * consume this; city play passes its zone/rain, the original its
 * routine phase.
 */
export function pedestrianTargetCount(
  phase: LightPhase, raining: boolean, zoneDensity = 2,
): number {
  const base = { dawn: 10, day: 15, dusk: 10, night: 5 }[phase];
  const zone = zoneDensity <= 1 ? .55 : 1;
  const rain = raining ? .45 : 1;
  return Math.max(0, Math.min(RESIDENT_CAP, Math.round(base * zone * rain)));
}
export type ResidentMotion = 'idle' | 'walk' | 'run';
export type ResidentReactionPose = { readonly stage: 'fall' | 'get-up'; readonly progress: number };
export const DRIVER_PULL_SECONDS = .26;
export type ResidentPose = Point & { yaw: number; motion: ResidentMotion; seconds: number; footY?: number; eventBend?: number; fishingLift?: number; retailDrink?: boolean; shopPose?: 'sit' | 'serve' | 'order'; reaction?: ResidentReactionPose } & { ambientScale?: number; ambientPose?: 'keys' | 'picnic' | 'hop' };
export type ResidentStreetPose = { scold?: boolean; phoneRaise?: number };
/** Shared witness-phone presentation: raise, hold, lower over 3.6 s. */
export const phoneRaiseAt = (elapsed: number): number =>
  Math.max(0, Math.min(1, elapsed / .42, (3.6 - elapsed) / .48));
export const RESIDENT_RADIUS = .29;
export const RESIDENT_HALF_HEIGHT = .78;
export const RESIDENT_FALL_SECONDS = .42;
export const RESIDENT_DOWN_SECONDS = .33;
export const RESIDENT_GET_UP_SECONDS = .66;
const DRIVER_RESERVE = 2;

export interface ResidentBody {
  readonly token?: Readonly<{ id:number }>;
  move(pose: ResidentPose): void;
  clear(point: Point): boolean;
  touchesPlayer(): boolean;
  dispose(): void;
}
export interface ResidentVehicleHazard extends Point {
  readonly player?: boolean; readonly vx: number; readonly vz: number; readonly halfWidth: number; readonly halfLength: number;
}
export interface ResidentThreats {
  readonly walker?: Point & { readonly dx: number; readonly dz: number; readonly sprint: boolean };
  readonly vehicles?: readonly ResidentVehicleHazard[];
}

/** A moving car must actually reach the resident's sidewalk, not merely pass nearby in its lane. */
export function approachingVehicle(point: Point, car: ResidentVehicleHazard): boolean {
  const speed = Math.hypot(car.vx, car.vz);
  if (speed < 1.5) return false;
  const dx = car.vx / speed, dz = car.vz / speed;
  const x = point.x - car.x, z = point.z - car.z;
  const forward = x * dx + z * dz;
  if (forward < .15 || forward > car.halfLength + Math.min(7, speed * 1.05)
    || Math.abs(x * dz - z * dx) > car.halfWidth + .55) return false;
  const edge = Math.max(0, forward - car.halfLength);
  // Do not react to a road car whose predicted footprint never encroaches on a sidewalk.
  return [edge, forward].some(length => [-car.halfWidth, 0, car.halfWidth].some(side =>
    surfaceAt({ x: car.x + dx * length + dz * side, z: car.z + dz * length - dx * side }) === 'concrete'));
}
export interface ResidentVisual {
  move(pose: ResidentPose & ResidentStreetPose): void;
  dispose(): void;
}
export interface ResidentPath {
  readonly id: number;
  readonly points: readonly Point[];
  readonly length: number;
  readonly offsets: readonly number[];
  readonly plazaVisit?: true;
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
  if (paths) return paths;
  const ordinary = samplePedestrianWalks();
  return paths = [...ordinary, ...civicVisitWalks].flatMap((strip, index) => {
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
    return runs.map(points => ({ points, plazaVisit: index >= ordinary.length }));
  }).map(({points,plazaVisit},id)=>{
    let length=0;
    const offsets=points.map((p,i)=> i ? length+=distance(p,points[i-1]!) : 0);
    return {id,points,offsets,length,...(plazaVisit ? {plazaVisit:true as const} : {})};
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

type Actor = { id: string; path: ResidentPath | null; position: ResidentPose; previous: ResidentPose;
  progress: number; direction: number; pauseUntil: number; phase: number; canJog: boolean; visual: ResidentVisual;
  body?: ResidentBody; recovering?: { since: number; away: Point }; fleeing?: { until: number; away: Point; run: boolean };
  cooldown?: number; fixture?: boolean; returning?: boolean;
  plazaDwellUntil?: number; nextPlazaDwell?: number;
  scoldSince?: number; phoneSince?: number; hopSince?: number;
  pull?: { from: Point & { footY: number }; since: number }; curbLift?: number };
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

export function getResidentReactionInspection() {
  const reference = { x: -40, z: 0 };
  const sites = getResidentPaths().flatMap(path => {
    const result: { path: ResidentPath; progress: number; player: Point }[] = [];
    for (let progress = 8; progress < path.length - 8; progress += 2) {
      const site = sampleResident(path, progress, 1), player = sampleResident(path, progress - 3.2, 1);
      const dx = site.x - player.x, dz = site.z - player.z;
      if (Math.min(Math.abs(dx), Math.abs(dz)) < .12) result.push({ path, progress, player });
    }
    return result;
  });
  return sites.sort((a,b) => distance(a.player,reference) - distance(b.player,reference))[0]!;
}

type ResidentOptions = {
  readonly body?: (position: Point) => ResidentBody | null;
  readonly fixture?: ReturnType<typeof getResidentReactionInspection>;
};

export function createResidents(attach: (id:string)=>ResidentVisual, options: ResidentOptions = {}) {
  index ??= makeIndex();
  const sites=index, actors=new Map<string,Actor>();
  let serial=0, removed=0, seconds=0, nextSpawn=0, inspectionSpawned=false, nextScold=0, nextCrashWitness=0;
  function release(actor:Actor){
    actors.delete(actor.id);
    try { actor.body?.dispose(); } finally { actor.visual.dispose(); }
    removed++;
  }
  function blocked(p:Point,hazards:readonly (Point & {radius:number})[],ignore?:Actor){
    return hazards.some(h=>distance(p,h)<h.radius+.48) ||
      [...actors.values()].some(a=>a!==ignore && distance(p,a.position)<1.15);
  }
  let outdoorPhase: LightPhase | undefined;
  function spawn(position: ResidentPose, path: ResidentPath | null, progress: number, direction: number, fixture = false) {
    const body = options.body?.(position);
    if (options.body && !body) return null;
    const id = 'resident:' + (serial + 1);
    try {
      const visual = attach(id);
      const actor: Actor = {id,path,progress,direction,position,previous:position,pauseUntil:0,
        phase:position.seconds,canJog:(serial+1)%3===0,visual,...(body ? { body } : {}),fixture};
      try { visual.move(position); } catch (error) { visual.dispose(); throw error; }
      serial++;
      actors.set(id,actor);
      return actor;
    } catch (error) { body?.dispose(); throw error; }
  }
  const normalized = (dx: number, dz: number): Point => {
    const n = Math.hypot(dx,dz);
    return n > .001 ? { x:dx/n,z:dz/n } : { x:0,z:1 };
  };
  function reaction(a: Actor, away: Point) {
    delete a.phoneSince; delete a.scoldSince; delete a.hopSince;
    a.recovering = { since: seconds, away };
    delete a.fleeing;
    a.position = { ...a.position, yaw: Math.atan2(-away.x,-away.z), motion:'idle',
      reaction:{ stage:'fall',progress:0 } };
  }
  function keyPose(a: Actor, stage: ResidentReactionPose['stage'], progress: number) {
    a.position = { ...a.position, motion:'idle', seconds:seconds+a.phase, reaction:{stage,progress} };
  }
  function flee(a: Actor, away: Point, run: boolean) {
    delete a.phoneSince;
    a.fleeing = { away, run, until: seconds + (run ? 2.6 : 1.4) };
    a.returning = true;
    a.cooldown = seconds + (run ? 3 : 1.8);
  }
  const ground = (p: Point, driver: boolean) => {
    const surface = surfaceAt(p);
    return surface === 'concrete' || surface === 'grass' || (driver && surface === 'asphalt');
  };
  function moveFree(a: Actor, target: Point, ready: (p: Point) => boolean, speed: number, dt: number) {
    const step = Math.min(speed*dt,distance(a.position,target));
    const direction = normalized(target.x-a.position.x,target.z-a.position.z);
    const next = { x:a.position.x + step*direction.x, z:a.position.z + step*direction.z };
    if (step < .001 || !ground(next, !a.path) || !ready(next) || a.body?.clear(next) === false
      || [...actors.values()].some(other => other!==a && distance(next,other.position)<2*RESIDENT_RADIUS)) return false;
    a.position = {...next,yaw:Math.atan2(direction.x,direction.z),motion:speed>2?'run':'walk',seconds:seconds+a.phase};
    return true;
  }
  function advance(a: Actor, dt: number, hazards: readonly (Point & {radius:number})[], ready: (p:Point)=>boolean,
      threats: ResidentThreats) {
    const idle = () => { const {reaction:_,...pose}=a.position; a.position={...pose,motion:'idle',seconds:seconds+a.phase}; };
    if (a.recovering) {
      const elapsed=Math.max(0,seconds-a.recovering.since);
      if (elapsed < RESIDENT_FALL_SECONDS+RESIDENT_DOWN_SECONDS) {
        keyPose(a,'fall',Math.min(1,elapsed/RESIDENT_FALL_SECONDS)); return;
      }
      const up=(elapsed-RESIDENT_FALL_SECONDS-RESIDENT_DOWN_SECONDS)/RESIDENT_GET_UP_SECONDS;
      const {away}=a.recovering;
      if (up<.85) { keyPose(a,'get-up',up); return; }
      // A walker can stop exactly where the tall capsules touched. Leave a little room
      // on supported ground before standing rather than getting stuck on that contact.
      if (a.body?.clear(a.position)===false) {
        const clear=[.12,.24,.36].map(offset=>({x:a.position.x+away.x*offset,z:a.position.z+away.z*offset}))
          .find(point=>ground(point,!a.path) && ready(point) && a.body!.clear(point));
        if(!clear){keyPose(a,'get-up',.85);return;}
        a.position={...a.position,...clear};
      }
      if(up<1){keyPose(a,'get-up',up);return;}
      delete a.recovering; idle(); flee(a,away,true);
    }
    if (!a.fleeing && seconds >= (a.cooldown ?? 0)) {
      const {walker}=threats;
      if (walker && a.body?.touchesPlayer() &&
        (a.position.x-walker.x)*walker.dx+(a.position.z-walker.z)*walker.dz>.015) {
        const away=normalized(a.position.x-walker.x,a.position.z-walker.z);
        if (walker.sprint) { reaction(a,away); return; }
        flee(a,away,false);
      } else {
        const car=threats.vehicles?.find(vehicle=>approachingVehicle(a.position,vehicle));
        if (car) {
          const cross=(a.position.x-car.x)*car.vz-(a.position.z-car.z)*car.vx;
          const sign=cross>=0?1:-1;
          flee(a,normalized(sign*car.vz,-sign*car.vx),true);
          if(car.player) {
            a.hopSince=seconds;
            if(seconds>=nextScold){nextScold=seconds+3; a.scoldSince=seconds;}
          }
        }
      }
    }
    if (a.phoneSince !== undefined) {
      if(seconds-a.phoneSince<3.6 && !a.fleeing){idle();return;}
      delete a.phoneSince;
    }
    if (a.fleeing && seconds < a.fleeing.until) {
      const {away,run}=a.fleeing;
      const moved=[0,.7,-.7,1.35,-1.35].some(angle => {
        const x=away.x*Math.cos(angle)-away.z*Math.sin(angle), z=away.z*Math.cos(angle)+away.x*Math.sin(angle);
        return moveFree(a,{x:a.position.x+x,z:a.position.z+z},ready,run?3.5:1.55,dt);
      });
      if(!moved)idle();
      return;
    }
    delete a.fleeing;
    if (!a.path || a.fixture) { idle(); return; }
    if (a.returning) {
      const home=sampleResident(a.path,a.progress,a.direction);
      if(distance(home,a.position)>.12){if(!moveFree(a,home,ready,1.25,dt))idle();return;}
      a.returning=false;
    }
    const inPlaza = outdoorPhase === 'dusk' && civicPlazaRoutineArea(a.position);
    if (inPlaza) {
      a.nextPlazaDwell ??= seconds + 2.8 + a.phase % 3;
      if (a.plazaDwellUntil !== undefined && seconds < a.plazaDwellUntil && !blocked(a.position,hazards,a)) { idle(); return; }
      if (seconds >= a.nextPlazaDwell && !blocked(a.position,hazards,a)) {
        a.plazaDwellUntil = seconds + 2.4 + a.phase % 2;
        a.nextPlazaDwell = seconds + 19 + a.phase % 7;
        idle();
        return;
      }
    } else {
      delete a.plazaDwellUntil;
      delete a.nextPlazaDwell;
    }
    const onJog=!inPlaza && a.canJog && (seconds+a.phase)%19>=14 && (seconds+a.phase)%19<17;
    const speed=onJog?2.45:1.28;
    let progress=Math.min(a.path.length,Math.max(0,a.progress+speed*dt*a.direction));
    if((progress===0||progress===a.path.length) && a.pauseUntil===0){
      a.direction*=-1; a.pauseUntil=seconds+.8; progress=a.progress;
    }
    let next=sampleResident(a.path,progress,a.direction);
    let motion:ResidentMotion=onJog?'run':'walk';
    if(seconds<a.pauseUntil || !ready(next) || blocked(next,hazards,a) || a.body?.clear(next)===false){
      progress=a.progress; next=sampleResident(a.path,progress,a.direction);motion='idle';
    }else a.pauseUntil=0;
    a.progress=progress; a.position={...next,motion,seconds:seconds+a.phase};
  }

  return {
    update(player:Point,view:Bounds,hazards:readonly (Point & {radius:number})[],ready:(p:Point)=>boolean, phase?: LightPhase){
      outdoorPhase=phase;
      for(const actor of actors.values()) if([actor.position,actor.previous].every(p=>
        distance(player,p)>87 && !inside(p,view,10))) release(actor);
      if (options.fixture) {
        const {path,progress}=options.fixture, pose=sampleResident(path,progress,1);
        if(!inspectionSpawned && ready(pose)){
          inspectionSpawned=Boolean(spawn({...pose,motion:'idle',seconds:0},path,progress,1,true));
        }
        return;
      }
      if([...actors.values()].filter(a=>a.path).length>=(phase ? pedestrianTargetCount(phase,false) : RESIDENT_CAP) || seconds<nextSpawn) return;
      nextSpawn=seconds+.32;
      const eligible:{site:Site; rank:number}[]=[];
      for(let x=cell(player.x-65);x<=cell(player.x+65);x++) for(let z=cell(player.z-65);z<=cell(player.z+65);z++){
        for(const site of sites.get(x+','+z)??[]){
          if(site.path.plazaVisit && phase!=='dusk') continue;
          const d=distance(player,site.p);
          if(d>65||d<13||inside(site.p,view,2)||!ready(site.p)||blocked(site.p,hazards)) continue;
          if([...actors.values()].some(a=>distance(a.position,site.p)<8 ||
            a.path?.id===site.path.id)) continue;
          eligible.push({site,rank:d+(phase ? residentRoutineOffset(phase,site.p) : 0)-(site.path.plazaVisit ? 14 : 0)});
        }
      }
      eligible.sort((a,b)=>a.rank-b.rank);
      for(const {site:{path,progress}} of eligible){
        const forward=sampleResident(path,Math.min(path.length,progress+5),1);
        const back=sampleResident(path,Math.max(0,progress-5),-1);
        const direction=(phase && routineDirection(phase,forward,back)) ?? (distance(forward,player)<distance(back,player)?1:-1);
        const gaitOffset=((serial+1)*3.71)%19;
        if(spawn({...sampleResident(path,progress,direction),motion:'idle',seconds:gaitOffset},path,progress,direction)) break;
      }
    },
    step(dt:number,hazards:readonly (Point & {radius:number})[],ready:(point:Point)=>boolean, threats: ResidentThreats = {}){
      seconds+=dt;
      for(const a of actors.values()){
        a.previous=a.position;
        advance(a,dt,hazards,ready,threats);
        // Step onto/off raised sidewalks: visual footY and the body
        // floor (main.ts reads footY) share this smoothed lift.
        a.curbLift = approachCurbLift(a.curbLift ?? curbHeightAt(a.position),
          curbHeightAt(a.position), dt);
        a.position = { ...a.position, footY: PAVEMENT_Y + a.curbLift };
        a.body?.move(a.position);
      }
    },
    roadKnockdown(bodies: readonly Readonly<{id:number}>[], source: Point) {
      let struck=false;
      for(const actor of actors.values()){
        if(actor.recovering || !actor.body?.token || !bodies.includes(actor.body.token))continue;
        reaction(actor,normalized(actor.position.x-source.x,actor.position.z-source.z));
        actor.previous=actor.position;
        struck=true;
      }
      return struck;
    },
    reportCrash(source: Point, struck: readonly Readonly<{id:number}>[] = []) {
      if(seconds<nextCrashWitness) return false;
      let nearest: Actor | undefined, nearestDistance=12;
      for(const actor of actors.values()){
        if(!actor.path || actor.recovering || actor.fleeing || actor.phoneSince !== undefined ||
          (actor.body?.token && struck.includes(actor.body.token))) continue;
        const d=distance(actor.position,source);
        if(d>nearestDistance) continue;
        nearestDistance=d; nearest=actor;
      }
      if(!nearest) return false;
      nextCrashWitness=seconds+9;
      nearest.phoneSince=seconds;
      nearest.position={...nearest.position,yaw:Math.atan2(source.x-nearest.position.x,source.z-nearest.position.z),motion:'idle'};
      return true;
    },
    witnesses() {
      return [...actors.values()].flatMap(a=>a.path && !a.recovering && a.body?.token ?
        [{point:{x:a.position.x,y:1.32,z:a.position.z},body:a.body.token}] : []);
    },
    canEjectDriver() { return [...actors.values()].filter(a=>!a.path).length < DRIVER_RESERVE; },
    prepareDriver(point: Point, awayFrom: Point, seat: Point & { footY: number }) {
      if ([...actors.values()].filter(actor=>!actor.path).length >= DRIVER_RESERVE) return null;
      const a=spawn({...point,yaw:0,motion:'idle',seconds},null,0,1);
      if(!a)return null;
      return {
        start() {
          reaction(a,normalized(point.x-awayFrom.x,point.z-awayFrom.z));
          a.recovering!.since += DRIVER_PULL_SECONDS * .75;
          a.pull={from:seat,since:seconds};
          a.previous=a.position;
          a.body?.move(a.position);
        },
        dispose(){release(a);},
      };
    },
    render(alpha:number){
      for(const a of actors.values()){
        const {previous:p,position:q}=a;
        const reaction=p.reaction?.stage === q.reaction?.stage && p.reaction && q.reaction ?
          {...q.reaction,progress:p.reaction.progress+(q.reaction.progress-p.reaction.progress)*alpha} : q.reaction;
        let x=p.x+(q.x-p.x)*alpha,z=p.z+(q.z-p.z)*alpha;
        let footY: number | undefined;
        if(a.pull){
          const elapsed=seconds-a.pull.since - (q.seconds - p.seconds)*(1-alpha);
          const t=Math.max(0,Math.min(1,elapsed/DRIVER_PULL_SECONDS));
          if(t===1)delete a.pull;
          else {
            const eased=t*t*(3-2*t);
            x=a.pull.from.x+(x-a.pull.from.x)*eased;
            z=a.pull.from.z+(z-a.pull.from.z)*eased;
            footY=PAVEMENT_Y+(a.pull.from.footY-PAVEMENT_Y)*(1-eased);
          }
        }
        const scold=a.scoldSince!==undefined && seconds-a.scoldSince<1.7;
        const phoneElapsed=a.phoneSince===undefined ? 0 : seconds-a.phoneSince;
        const phoneRaise=a.phoneSince===undefined ? undefined : phoneRaiseAt(phoneElapsed);
        const hop=(seconds-(a.hopSince??-1))/.4;
        if(hop>=0 && hop<1 && distance(p,q)>.001 && footY===undefined) footY=(q.footY??PAVEMENT_Y)+Math.sin(Math.PI*hop)*.31;
        const stepFootY = footY ?? ((p.footY ?? PAVEMENT_Y)
          + ((q.footY ?? PAVEMENT_Y) - (p.footY ?? PAVEMENT_Y)) * alpha);
        a.visual.move({...q,x,z,scold,...(phoneRaise===undefined?{}:{phoneRaise}),seconds:p.seconds+(q.seconds-p.seconds)*alpha,
          footY: stepFootY,...(reaction ? { reaction } : {})});
      }
    },
    collisionActors: () => [...actors.values()].map(actor => ({
      point: actor.position, release: () => release(actor),
    })),
    /** Narrow, synchronous ground-track feed; no diagnostic snapshot or path state. */
    appendTrackSources(out: TrackWalker[]) {
      for (const {id, position} of actors.values()) out.push({ id: `npc:${id}`,
        x: position.x, z: position.z, yaw: position.yaw, motion: position.motion });
    },
    snapshot(){return {cap:RESIDENT_CAP,spawned:serial,despawned:removed,live:[...actors.values()].map(({id,path,position,body,pull,scoldSince,phoneSince})=>({
      id,scolding:scoldSince!==undefined && seconds-scoldSince<1.7,phone:phoneSince!==undefined,path:path?.id??null,solid:body!==undefined,...(!path?{driver:true,pulling:pull!==undefined}:{}),...position}))};},
    dispose(){for(const actor of actors.values()) release(actor);},
  };
}
