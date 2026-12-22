import { indexOutgoing } from '../traffic/connections.ts';
import type { Point } from '../world/island.ts';
import { heightOnLand } from './map.ts';
import type { IslandDraft, MapRoad, RoadKind } from './map.ts';

export const ROAD_WIDTH = { main: 10, side: 6 } as const;
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
const mix = (a: Point, b: Point, t: number): Point => ({ x: a.x + (b.x-a.x)*t, z: a.z+(b.z-a.z)*t });
const BEND = 1 / 6;

/** Interpolating cubic Bézier pieces: authored knots are on the final curve. */
export function sampleRoad(road: MapRoad): Point[] {
  const p = road.points;
  const result = [p[0]!];
  for (let i=0; i<p.length-1; i++) {
    const a=p[i]!, b=p[i+1]!, before=p[i-1]??a, after=p[i+2]??b;
    const c={x:a.x+(b.x-before.x)*BEND,z:a.z+(b.z-before.z)*BEND};
    const d={x:b.x-(after.x-a.x)*BEND,z:b.z-(after.z-a.z)*BEND};
    const segments=Math.max(2,Math.min(96,Math.ceil(distance(a,b)/1.65)));
    for(let n=1;n<=segments;n++){
      const t=n/segments;
      result.push(mix(mix(mix(a,c,t),mix(c,d,t),t),mix(mix(c,d,t),mix(d,b,t),t),t));
    }
  }
  return result;
}

export type Lane = { id: string; from: string; to: string; road: number; points: Point[]; length: number; offsets: number[] };
type RoadEntry = { kind: RoadKind; points: Point[]; error: string | null };
export type RoadNetwork = { roads: RoadEntry[]; lanes: Lane[]; loose: Point[]; next: ReadonlyMap<string, Lane[]> };

export function closestRoadPoint(points: readonly Point[], cursor: Point) {
  let nearest: { point: Point; d: number; i: number; t: number } | undefined;
  for(let i=0;i<points.length-1;i++){
    const a=points[i]!, b=points[i+1]!, x=b.x-a.x, z=b.z-a.z;
    const t=Math.max(0,Math.min(1,((cursor.x-a.x)*x+(cursor.z-a.z)*z)/(x*x+z*z||1)));
    const point=mix(a,b,t), d=distance(point,cursor);
    if (!nearest || d<nearest.d) nearest={point,d,i,t};
  }
  return nearest;
}

export function snapRoadEndpoint(roads: readonly MapRoad[], cursor: Point, kind: RoadKind): Point {
  let best=3.5, point=cursor;
  for(const road of roads) {
    // Side streets may connect to earlier side streets as well.
    if(kind==='main'&&road.kind!=='main') continue;
    const hit=closestRoadPoint(sampleRoad(road),cursor);
    if(hit&&hit.d<best){point=hit.point;best=hit.d;}
  }
  return point;
}

const nodeKey = (p: Point) => Math.round(p.x * 5) + ':' + Math.round(p.z * 5);
const offset = (p: Point, a: Point, b: Point, metres: number): Point => {
  const d=distance(a,b)||1;
  return {x:p.x-(b.z-a.z)/d*metres,z:p.z+(b.x-a.x)/d*metres};
};

export function buildRoadNetwork(map: IslandDraft): RoadNetwork {
  const roads:RoadEntry[] = map.roads.map(road => ({ kind:road.kind, points:sampleRoad(road), error:null }));
  const joins = roads.map(_=>new Map<number, Point>());
  // Split a host road wherever another road end meets its Bézier centreline.
  for(const [j, road] of roads.entries()) {
    for(const i of [0,road.points.length-1]) {
      const end=road.points[i]!;
      let hit: ({ index: number } & NonNullable<ReturnType<typeof closestRoadPoint>>) | undefined;
      for(const [index,other] of roads.entries()){
        if(index===j)continue;
        const pick=closestRoadPoint(other.points,end);
        if(pick&&pick.d<=.32&&(!hit||pick.d<hit.d)){hit={...pick,index};}
      }
      if(!hit) continue;
      const t=hit.t < .001 ? hit.i : hit.t > .999 ? hit.i+1 : hit.i+hit.t;
      const joined=joins[hit.index]!.get(t)??hit.point;
      joins[hit.index]!.set(t,joined);
      joins[j]!.set(i,joined);
    }
  }
  // Split true crossings too. Bucket nearby sampled segments so a large
  // imported map does not compare every segment with every other segment.
  type Segment = { road:number; i:number; a:Point; b:Point };
  const buckets=new Map<string,Segment[]>();
  const cross=(a:Point,b:Point)=>a.x*b.z-a.z*b.x;
  for(const [road,r] of roads.entries())for(let i=0;i<r.points.length-1;i++){
    const a=r.points[i]!,b=r.points[i+1]!;
    const seen=new Set<string>();
    const dx={x:b.x-a.x,z:b.z-a.z};
    const keys:string[]=[];
    for(let x=Math.floor(Math.min(a.x,b.x)/6);x<=Math.floor(Math.max(a.x,b.x)/6);x++)
      for(let z=Math.floor(Math.min(a.z,b.z)/6);z<=Math.floor(Math.max(a.z,b.z)/6);z++) keys.push(x+':'+z);
    for(const key of keys){
      const neighbors=buckets.get(key)??[];
      for(const other of neighbors){
        if(other.road===road)continue;
        const id=other.road+':'+other.i;
        if(seen.has(id))continue;
        seen.add(id);
        const dy={x:other.b.x-other.a.x,z:other.b.z-other.a.z};
        const denom=cross(dx,dy);
        if(Math.abs(denom)<1e-5)continue;
        const towards={x:other.a.x-a.x,z:other.a.z-a.z};
        const t=cross(towards,dy)/denom,u=cross(towards,dx)/denom;
        if(t < -1e-7 || t > 1+1e-7 || u < -1e-7 || u > 1+1e-7)continue;
        const at=(index:number,fraction:number)=>index+(fraction<.0001?0:fraction>.9999?1:fraction);
        const one=at(i,t), two=at(other.i,u);
        const hit=joins[road]!.get(one)??joins[other.road]!.get(two)??mix(a,b,t);
        joins[road]!.set(one,hit);joins[other.road]!.set(two,hit);
      }
      neighbors.push({road,i,a,b});
      buckets.set(key,neighbors);
    }
  }
  const lanes:Lane[]=[];
  const ends = new Map<string,{ at:Point; degree:number }>();
  for(const [r,road] of roads.entries()){
    const sorted=new Map(road.points.map((p,i)=>[i,p]));
    for(const [k,p] of joins[r]!) sorted.set(k,p);
    const entries=[...sorted].sort((a,b)=>a[0]-b[0]);
    const ps=entries.map(e=>e[1]);
    let prev: number|null=null;
    for(const [i,p] of ps.entries()){
      const a=ps[Math.max(0,i-1)]!, b=ps[Math.min(ps.length-1,i+1)]!;
      const ground=heightOnLand(map,p);
      const width=ROAD_WIDTH[road.kind]/2;
      if(ground===null||[-width,width].some(d=>heightOnLand(map,offset(p,a,b,d))===null)) {
        road.error='Road or shoulder leaves the land';break;
      }
      if(i && prev!==null && distance(p,ps[i-1]!)>.02 && Math.abs(ground-prev)/distance(p,ps[i-1]!)>.28){
        road.error='Road grade is too steep';break;
      }
      prev=ground;
    }
    if(road.error) continue;
    const nodes=new Set([0, entries.at(-1)![0], ...joins[r]!.keys()]);
    let start=0, edge=0;
    for(let i=1;i<entries.length;i++){
      if(!nodes.has(entries[i]![0]))continue;
      const path=ps.slice(start,i+1);
      start=i;
      if(distance(path[0]!,path.at(-1)!)<.1&&path.length<=2)continue;
      const a=path[0]!,b=path.at(-1)!;
      for(const point of [a,b]) {
        const key=nodeKey(point), found=ends.get(key);
        if(found) found.degree++;
        else ends.set(key,{at:point,degree:1});
      }
      for(const [direction, travel] of [path,[...path].reverse()].entries()){
        const points=travel.map((p,j)=>offset(p,travel[Math.max(0,j-1)]!,travel[Math.min(travel.length-1,j+1)]!,road.kind==='main'?2.4:1.55));
        const offsets=[0];
        for(let j=1;j<points.length;j++) offsets.push(offsets[j-1]!+distance(points[j-1]!,points[j]!));
        const length=offsets.at(-1)!;
        if(length>.1)lanes.push({id:r+':'+edge+':'+direction,road:r,from:nodeKey(travel[0]!),to:nodeKey(travel.at(-1)!),points,offsets,length});
      }
      edge++;
    }
  }
  const next = indexOutgoing(lanes,lane=>lane.from);
  return {roads,lanes,loose:[...ends.values()].filter(x=>x.degree===1).map(x=>x.at),next};
}

export function laneAt(lane: Lane, metres: number) {
  let i=1;
  while(i<lane.offsets.length-1 && lane.offsets[i]!<metres)i++;
  const a=lane.points[i-1]!, b=lane.points[i]!;
  const t=Math.max(0,Math.min(1,(metres-lane.offsets[i-1]!)/(lane.offsets[i]!-lane.offsets[i-1]!||1)));
  return {...mix(a,b,t),yaw:Math.atan2(b.x-a.x,b.z-a.z)};
}

/** At a junction, prefer onward links; reverse only at a dead end. */
export function outgoingTrafficLanes(network: RoadNetwork, lane: Lane): readonly Lane[] {
  const outgoing = network.next.get(lane.to) ?? [];
  const choices = outgoing.filter(route => route.to !== lane.from);
  return choices.length ? choices : outgoing;
}
