import { buildTrafficLane, sampleLane } from './lanes.ts';
import { frontClearanceFor, gateStopOffset, JUNCTION_STOP_GAP, junctionPathClear } from './lane-controller.ts';
import type { LaneObstacle } from './lane-controller.ts';
import type { createLaneGraph, TrafficLane } from './lanes.ts';
import { DEAD_ENDS, surfaceAt } from '../world/island.ts';
import type { Point } from '../world/island.ts';

export interface JunctionGate {
  readonly id: string;
  readonly enter: number;
  readonly exit: number;
  readonly priority: number;
}
type Zone = { readonly id: string; readonly center: Point; readonly radius: number };
type Lanes = ReturnType<typeof createLaneGraph>;
type PavedTurn = { readonly source: TrafficLane; readonly start: number; readonly finish: number; readonly path: readonly Point[] };
export type TrafficPlan = Readonly<{
  lane: TrafficLane;
  gates: readonly JunctionGate[];
  turn?: Readonly<{ approach: string; start: number; end: number }>;
  slow?: readonly (readonly [number, number])[];
  /** Metres into the source lane where a local connection starts. */
  sourceAt?: number;
  continuation?: Readonly<{ lane: string; at: number; direction: 'left' | 'right' | 'around' }>;
}>;
const gap = (a:Point,b:Point) => Math.hypot(a.x-b.x,a.z-b.z);
const corridor = (id: string) => id.split(':')[0]!;
const paved = (p: Point) => surfaceAt(p) === 'asphalt';
const along = (lane: TrafficLane, lo: number, hi: number): Point[] =>
  [sampleLane(lane,lo), ...lane.edges.filter(e=>e.end>lo+1e-6&&e.end<hi-1e-6).map(e=>e.to), sampleLane(lane,hi)];

function turn(from: TrafficLane, src: number, to: TrafficLane, dst: number, taxi = false) {
  const tv = sampleLane(from,src), uv = sampleLane(to,dst);
  const cross = tv.dx*uv.dz-tv.dz*uv.dx;
  if ((taxi ? Math.abs(cross) : cross) < .50) return null; // Do not turn onto a parallel lane.
  for (const reach of taxi ? [8,7,9,6,10,5,11,12,14,16] : [8,7,9,6,10,5]) {
    const lo=src-reach, hi=dst+reach;
    if(lo<0 || hi>to.length-1) continue;
    const a=sampleLane(from,lo), d=sampleLane(to,hi), handle=reach*.58, points:Point[]=[];
    for(let i=0;i<=24;i++) {
      const t=i/24,u=1-t, x=u*u*u*a.x+3*u*u*t*(a.x+a.dx*handle)+3*u*t*t*(d.x-d.dx*handle)+t*t*t*d.x,
        z=u*u*u*a.z+3*u*u*t*(a.z+a.dz*handle)+3*u*t*t*(d.z-d.dz*handle)+t*t*t*d.z;
      points.push({x,z});
    }
    const fits=points.every((p,i)=>{
      const s=points[Math.max(0,i-1)]!,e=points[Math.min(points.length-1,i+1)]!,len=gap(s,e);
      const ox=(e.z-s.z)*.85/len,oz=(s.x-e.x)*.85/len;
      return paved(p)&&paved({x:p.x+ox,z:p.z+oz})&&paved({x:p.x-ox,z:p.z-oz});
    });
    if(fits)return {lo,hi,points};
  }
  return null;
}

function relevantGates(lane: TrafficLane,zones:readonly Zone[], turnStart?:number): readonly JunctionGate[] {
  const result:JunctionGate[]=[];
  for(const zone of zones) {
    // All compiled edges are short. Widen by one metre to cover projected approaches.
    const edges=lane.edges.filter(e=>gap(e.from,zone.center)<zone.radius+1 || gap(e.to,zone.center)<zone.radius+1);
    if(!edges.length)continue;
    // A turnaround route passes the same zone on several legs; each
    // pass is its own gate instead of one route-spanning reservation.
    let runStart=edges[0]!.start, previous=edges[0]!;
    const push=(enter:number,exit:number)=>{
      if(exit+5<lane.length)
        result.push({id:zone.id,enter,exit,priority:lane.kind==='boulevard'&&(turnStart===undefined||turnStart>exit)?2:1});
    };
    for(const edge of edges.slice(1)) {
      if(edge.start-previous.end>20){push(runStart,previous.end);runStart=edge.start;}
      previous=edge;
    }
    push(runStart,previous.end);
  }
  return result.sort((a,b)=>a.enter-b.enter);
}

/** Compiles permitted right turns through the actual paved island, without altering lane geometry. */
export function createJunctionPlans(graph:Lanes, includeTaxi = false, includeNavigation = false) {
  const regular=graph.lanes.filter(l=>l.kind!=='connector');
  const connectors=graph.lanes.filter(l=>l.kind==='connector');
  const zonesByKey=new Map<string,Point[]>();
  const trips:PavedTurn[]=[];
  const taxiTrips:PavedTurn[]=[];
  for(const lane of connectors) {
    const id=lane.id.slice(0,lane.id.lastIndexOf(':'));
    const hits=graph.crossings.flatMap(c=>{
      const a=c.a.lane===lane.id?c.a:c.b.lane===lane.id?c.b:null;
      if(!a)return [];
      const b=a===c.a?c.b:c.a, road=regular.find(l=>l.id===b.lane);
      if(!road)return [];
      const key=`${id}/${corridor(road.id)}`, known=zonesByKey.get(key)??[];
      known.push(c.position);zonesByKey.set(key,known);
      return [{via:a.distance,on:b.distance,road}];
    }).sort((a,b)=>a.via-b.via);
    for(const taxi of includeTaxi ? [false,true] : [false]) for(const entry of hits) {
      if(!taxi && entry.road.kind==='boulevard'&&!entry.road.id.endsWith(':1'))continue;
      const into=turn(entry.road,entry.on,lane,entry.via,taxi);
      if(!into)continue;
      for(const exit of hits) {
        if(exit.via<=into.hi+10||corridor(entry.road.id)===corridor(exit.road.id) ||
            (!taxi && exit.road.kind==='boulevard'&&!exit.road.id.endsWith(':1')))continue;
        const out=turn(lane,exit.via,exit.road,exit.on,taxi);
        if(!out||out.lo<=into.hi+3)continue;
        // Keep the prefix identical so a cab can choose a turn without moving its body.
        const first=along(entry.road,0,into.lo);
        const middle=[...into.points.slice(1),...along(lane,into.hi,out.lo).slice(1),...out.points.slice(1)];
        const length=middle.reduce((total,p,i)=>total+gap(p,i===0?first.at(-1)!:middle[i-1]!),0);
        const path=[...first,...middle,...along(exit.road,out.hi,exit.road.length).slice(1)];
        if(taxi && !middle.every(paved))continue;
        (taxi ? taxiTrips : trips).push({source:entry.road,start:into.lo,finish:into.lo+length,path});
        if(!taxi)break;
      }
    }
  }
  const zones=[...zonesByKey].map(([id,points])=>{
    const center=points.reduce((p,a)=>({x:p.x+a.x/points.length,z:p.z+a.z/points.length}),{x:0,z:0});
    return {id,center,radius:Math.max(...points.map(p=>gap(center,p)))+6.5};
  });
  const plans=new Map<string,TrafficPlan>();
  for(const lane of regular) plans.set(lane.id,{lane,gates:relevantGates(lane,zones)});
  for(const [i,t] of trips.entries()) {
    const lane=buildTrafficLane({id:`turn:${i}`,kind:t.source.kind,points:t.path});
    plans.set(lane.id,{lane,gates:relevantGates(lane,zones,t.start),turn:{approach:t.source.id,start:t.start,end:t.finish}});
  }
  // Dead-end turnaround routes: drive to the turning circle, loop
  // around it onto the opposite lane, drive back, loop again and
  // repeat the approach leg, so ambient cars turn instead of stopping
  // or vanishing at the road end. The prefix is the approach lane
  // itself, so a spawn can adopt the plan without moving its body.
  const loop = (from: TrafficLane, to: TrafficLane): Point[] => {
    const end = sampleLane(from, from.length), start = sampleLane(to, 0);
    const reach = 5.6, points: Point[] = [];
    for (let i = 1; i <= 16; i++) {
      const t = i / 16, u = 1 - t;
      points.push({
        x: u*u*u*end.x + 3*u*u*t*(end.x + end.dx * reach)
          + 3*u*t*t*(start.x + end.dx * reach) + t*t*t*start.x,
        z: u*u*u*end.z + 3*u*u*t*(end.z + end.dz * reach)
          + 3*u*t*t*(start.z + end.dz * reach) + t*t*t*start.z,
      });
    }
    return points;
  };
  const pavedLoop = (points: readonly Point[]) => points.every((point, i) => {
    const a = points[Math.max(0, i - 1)]!, b = points[Math.min(points.length - 1, i + 1)]!;
    const len = gap(a, b) || 1, ox = (b.z - a.z) * .85 / len, oz = (a.x - b.x) * .85 / len;
    return paved(point) && paved({ x: point.x + ox, z: point.z + oz })
      && paved({ x: point.x - ox, z: point.z - oz });
  });
  for (const end of DEAD_ENDS) {
    if (!end.approach || !end.exit) continue;
    const approach = regular.find(lane => lane.id === end.approach);
    const exit = regular.find(lane => lane.id === end.exit);
    if (!approach || !exit) continue;
    const first = loop(approach, exit), second = loop(exit, approach);
    if (!pavedLoop(first) || !pavedLoop(second)) continue;
    const legA = along(approach, 0, approach.length);
    const legB = along(exit, 0, exit.length);
    const path = [...legA, ...first, ...legB.slice(1), ...second, ...legA.slice(1)];
    const lane = buildTrafficLane({ id: `turnaround:${approach.id}`, kind: approach.kind, points: path });
    const loopLength = (points: readonly Point[], from: Point) =>
      points.reduce((total, point, i) => total + gap(point, i === 0 ? from : points[i - 1]!), 0);
    const firstEnd = approach.length + loopLength(first, legA.at(-1)!);
    const secondStart = firstEnd + exit.length;
    const secondEnd = secondStart + loopLength(second, legB.at(-1)!);
    plans.set(lane.id, { lane, gates: relevantGates(lane, zones, approach.length),
      turn: { approach: approach.id, start: approach.length, end: firstEnd },
      slow: [[approach.length, firstEnd], [secondStart, secondEnd]],
      continuation: { lane: exit.id, at: 0, direction: 'around' } });
  }
  // Adjacent small intersections can share a stopping footprint. Reserve such
  // groups together instead of letting two cars reserve opposite ends.
  const ids=new Map<string,string>();
  function root(id:string):string {const next=ids.get(id);return next?root(next):id;}
  for(const plan of plans.values()) for(let i=1;i<plan.gates.length;i++) {
    const before=plan.gates[i-1]!,after=plan.gates[i]!;
    if(before.exit+7<after.enter)continue;
    const a=root(before.id),b=root(after.id);
    if(a!==b)ids.set(b,a);
  }
  for(const [i,t] of taxiTrips.entries()) {
    const lane=buildTrafficLane({id:`taxi-turn:${i}`,kind:t.source.kind,points:t.path});
    // Reuse the same groups with ambient traffic, never reserve an independent crossing.
    plans.set(lane.id,{lane,gates:relevantGates(lane,zones,t.start),turn:{approach:t.source.id,start:t.start,end:t.finish}});
  }
  // Navigation connections are individual paved turns, not destination
  // trips. Use existing conflict groups, and reject links whose gates
  // cannot safely coexist with the original intersection reservations.
  if(includeNavigation) {
    for(const lane of connectors) plans.set(lane.id,{lane,gates:relevantGates(lane,zones)});
    const byId = new Map(graph.lanes.map(lane=>[lane.id,lane]));
    const seen = new Set<string>();
    for(const crossing of graph.crossings) for(const [a,b] of [[crossing.a,crossing.b],[crossing.b,crossing.a]] as const) {
      const from=byId.get(a.lane)!, to=byId.get(b.lane)!;
      if((from.kind==='connector')===(to.kind==='connector'))continue;
      const v=sampleLane(from,a.distance), w=sampleLane(to,b.distance);
      const cross=v.dx*w.dz-v.dz*w.dx;
      if(Math.abs(cross)<.5)continue;
      const direction=cross>0?'right':'left';
      // Do not turn across the adjacent same-direction lane.
      const turnLane = direction==='right'?':1':':0';
      if([from,to].some(l=>l.kind==='boulevard'&&!l.id.endsWith(turnLane)))continue;
      const key=from.id+'>'+to.id+':'+Math.round(a.distance/3);
      if(seen.has(key))continue;
      const curve=turn(from,a.distance,to,b.distance,true);
      if(!curve)continue;
      seen.add(key);
      const sourceAt=Math.max(0,curve.lo-70);
      const first=along(from,sourceAt,curve.lo), middle=curve.points.slice(1);
      const length=middle.reduce((total,p,i)=>total+gap(p,i===0?first.at(-1)!:middle[i-1]!),0);
      const path=[...first,...middle,...along(to,curve.hi,Math.min(to.length,curve.hi+100)).slice(1)];
      const start=curve.lo-sourceAt;
      const lane=buildTrafficLane({id:'navigation:'+key,kind:from.kind,points:path});
      const gates=relevantGates(lane,zones,start);
      if(!gates.some(g=>g.enter<=start&&g.exit>=start))continue;
      plans.set(lane.id,{lane,gates,sourceAt,turn:{approach:from.id,start,end:start+length},
        continuation:{lane:to.id,at:curve.hi,direction}});
    }
  }
  for(const [id,plan] of plans) {
    const gates:JunctionGate[]=[];
    for(const gate of plan.gates) {
      const key=root(gate.id),first=gates.at(-1);
      // Merge only adjacent reservations; a turnaround route passes the
      // same junction again much later and must keep a separate gate
      // (same id, so signal/reservation semantics stay shared).
      if(first && first.id===key && gate.enter-first.exit<7)
        gates[gates.length-1]={...first,exit:Math.max(first.exit,gate.exit),priority:Math.min(first.priority,gate.priority)};
      else gates.push({...gate,id:key});
    }
    // If a novel route has no room to queue between distinct reservations,
    // exclude it rather than changing ambient traffic's conflict groups.
    if((id.startsWith('taxi-turn:') || id.startsWith('navigation:') || (includeNavigation && plan.lane.kind==='connector')) && gates.some((gate,i)=>i>0 && gates[i-1]!.exit+7>=gate.enter)) plans.delete(id);
    else plans.set(id,{...plan,gates});
  }
  return plans;
}

/** Request early enough to stop at the line with normal 3 m/s^2 braking. */
export const GATE_REQUEST_DISTANCE = 28;

export type JunctionApproach = {
  readonly actor: string;
  readonly serial: number;
  readonly gate: JunctionGate;
  readonly progress: number;
  readonly exitOpen: boolean;
  readonly movement?: 'main' | 'side';
  /** Approaches commit at the centre stop position
   * (gateStopOffset), before the front enters the footprint. */
  readonly commitDistance?: number;
  /** Reservation is held until progress passes exit + clearance,
   * i.e. the complete vehicle has cleared the connector/exit. */
  readonly clearance?: number;
};

/**
 * One reservation per junction. Buffered exits and a starvation bound
 * keep queues moving. `mayEnter` is grant-time permission;
 * `keepGrant` (default: same) is rechecked to revoke an unentered
 * grant. They differ where permission is a momentary gap judgement
 * (roundabout yield): revoking a committed entry for a closing gap
 * strands it past its stop line in the circulating path, while a
 * signal turning red must still revoke.
 */
export function createJunctionControl(
    mayEnter: (approach: JunctionApproach) => boolean = () => true,
    keepGrant: (approach: JunctionApproach) => boolean = mayEnter) {
  const owners=new Map<string,JunctionApproach>();
  const requestTime=new Map<string,{gate:string;time:number}>();
  let time=0,granted=0,cleared=0;
  function releasePassed(active: ReadonlyMap<string,number>) {
    for(const [id,owner] of owners) {
      const progress=active.get(owner.actor);
      if(progress===undefined || progress>owner.gate.exit+(owner.clearance ?? 3)) {
        owners.delete(id);
        if(progress!==undefined)cleared++;
      }
    }
  }
  return {
    releasePassed,
    /** A displaced vehicle can give up an unentered grant only after its
     * caller confirms the physical body is clear of the junction. */
    releaseUnentered(actor:string, progress:number) {
      for(const [id,owner] of owners)
        if(owner.actor===actor&&progress<owner.gate.enter-(owner.commitDistance??gateStopOffset(2.1)))owners.delete(id);
    },
    step(approaches:readonly JunctionApproach[], active:ReadonlyMap<string,number>, dt:number) {
      time+=dt;
      releasePassed(active);
      for(const [id,owner] of owners) {
        const progress=active.get(owner.actor);
        const blockedBeforeEntry=progress!==undefined&&progress<owner.gate.enter-(owner.commitDistance ?? gateStopOffset(2.1))&&
          (!keepGrant(owner) || approaches.some(a=>a.actor===owner.actor&&a.gate.id===id&&(!a.exitOpen || !keepGrant(a))));
        if(progress===undefined || progress<owner.gate.enter-(GATE_REQUEST_DISTANCE+12) || blockedBeforeEntry) owners.delete(id);
      }
      const waiting=new Map<string,JunctionApproach[]>();
      for(const a of approaches) {
        if(owners.get(a.gate.id)?.actor===a.actor || a.gate.enter-a.progress>GATE_REQUEST_DISTANCE)continue;
        if(requestTime.get(a.actor)?.gate!==a.gate.id)requestTime.set(a.actor,{gate:a.gate.id,time});
        if(!a.exitOpen||!mayEnter(a)||owners.has(a.gate.id))continue;
        const line=waiting.get(a.gate.id)??[];
        line.push(a);waiting.set(a.gate.id,line);
      }
      for(const actor of requestTime.keys()) if(!active.has(actor))requestTime.delete(actor);
      for(const [id,line] of waiting) {
        const age=(a:JunctionApproach)=>time-requestTime.get(a.actor)!.time;
        // An older wait takes precedence after five seconds, otherwise main through traffic goes first.
        line.sort((a,b)=>Number(age(b)>5)-Number(age(a)>5) ||
          ((age(a)>5&&age(b)>5)?age(b)-age(a):b.gate.priority-a.gate.priority) ||
          a.gate.enter-a.progress-(b.gate.enter-b.progress) || a.serial-b.serial);
        const first=line[0]!;
        owners.set(id,first);requestTime.delete(first.actor);granted++;
      }
    },
    owns: (actor:string,id:string)=>owners.get(id)?.actor===actor,
    snapshot:()=>({granted,cleared,owners:[...owners].map(([id,a])=>({id,actor:a.actor}))}),
  };
}

export function junctionExitIsOpen(lane: TrafficLane, gate:JunctionGate,
  obstacles:readonly LaneObstacle[], halfWidth=.97, halfLength=2.1) {
  // The whole proposed movement must be clear: conflict footprint
  // plus room beyond the exit to stop behind a queue with the rear
  // already clear (path end encodes the front-clearance envelope).
  const end=Math.min(lane.length,
    gate.exit+frontClearanceFor(halfLength)+JUNCTION_STOP_GAP);
  const points:Point[]=[];
  for(let s=gate.enter;s<end;s+=2)points.push(sampleLane(lane,s));
  points.push(sampleLane(lane,end));
  return junctionPathClear(points,halfWidth,halfLength,obstacles);
}

export function createJunctionInspection(plans:ReadonlyMap<string,TrafficPlan>) {
  const junction='crossing:301/boulevard';
  // The turning candidate must turn at this junction, not merely pass
  // through it on the way to a later side-street turn.
  const turning=[...plans.values()].find(p=>p.turn?.approach==='boulevard:west:1'
    &&p.gates.some(g=>g.id===junction&&p.turn!.start<=g.exit));
  const through=plans.get('boulevard:east:0');
  if(!turning||!through)return null;
  const gate=turning.gates.find(g=>g.id===junction)!, other=through.gates.find(g=>g.id===junction);
  if(!other)return null;
  const candidate=(lane:TrafficLane,progress:number,variant:number)=>{
    const {x,z,dx,dz}=sampleLane(lane,progress);
    return {lane,progress,x,z,dx,dz,variant};
  };
  return {player:sampleLane(turning.lane,gate.exit+5),gate,
    candidates:[candidate(through.lane,other.enter-16,0),candidate(turning.lane,gate.enter-16,1)]};
}
