import { createLaneGraph, sampleLane } from '../traffic/lanes.ts';
import { surfaceAt } from '../world/island.ts';
import type { Point, Bounds } from '../world/island.ts';
import type { TrafficLane } from '../traffic/lanes.ts';

type Node={ p:Point; next: number[]; lane:TrafficLane; progress:number; crossing:boolean };
const dist=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.z-b.z);
const offscreen=(p:Point,v:Bounds,pad:number)=>p.x<v.min.x-pad||p.x>v.max.x+pad||p.z<v.min.z-pad||p.z>v.max.z+pad;
export const policeOffscreen = (p:Point,v:Bounds)=>offscreen(p,v,7);

function build() {
  const {lanes,crossings}=createLaneGraph(), nodes:Node[]=[];
  const crossNodes = new Map<number, number[]>();
  for (const lane of lanes) {
    const samples: {s:number; cross?:number}[]=[];
    for (let s=3;s<lane.length-2;s+=2.5) samples.push({s});
    for (const [i,c] of crossings.entries()) {
      const match=c.a.lane===lane.id?c.a:c.b.lane===lane.id?c.b:null;
      if(match) samples.push({s:match.distance,cross:i});
    }
    samples.sort((a,b)=>a.s-b.s);
    let previous:number|undefined;
    for(const {s,cross} of samples){
      const p=sampleLane(lane,s);
      if(surfaceAt(p)!=='asphalt'){ previous=undefined;continue; }
      const id=nodes.length;
      nodes.push({p:{x:p.x,z:p.z},next:[],lane,progress:s,crossing:cross!==undefined});
      if(previous!==undefined && s-nodes[previous]!.progress<4.2) nodes[previous]!.next.push(id);
      previous=id;
      if(cross!==undefined){
        const others=crossNodes.get(cross)??[];
        for(const other of others){nodes[other]!.next.push(id); nodes[id]!.next.push(other);}
        others.push(id);crossNodes.set(cross,others);
      }
    }
  }
  return nodes;
}
let graph:Node[]|undefined;

/** Bounded lane routes. The unit never chooses a target based on a hidden avatar. */
export function createPoliceRoutes() {
  const nodes=graph??=build();
  function find(from: number, target:Point) {
    const origin=nodes[from]?.p;
    if(!origin)return [];
    const radius=Math.min(115,Math.max(58,dist(origin,target)+27));
    const queue=[from], costs=new Map([[from,0]]), previous=new Map<number,number>();
    let best=from, score=dist(origin,target)*3;
    for(let i=0;queue.length && i<1200;i++){
      queue.sort((a,b)=>(costs.get(b)!+.8*dist(nodes[b]!.p,target))-(costs.get(a)!+.8*dist(nodes[a]!.p,target)));
      const id=queue.pop()!, node=nodes[id]!, cost=costs.get(id)!;
      const d=dist(node.p,target), rank=d*3+cost*.30+(node.crossing?5:0);
      if(rank<score){ score=rank;best=id; }
      if(d<3 && !node.crossing)break;
      for(const to of node.next){
        const next=nodes[to]!;
        if(dist(origin,next.p)>radius)continue;
        const value=cost+dist(node.p,next.p)+(node.lane===next.lane?0:3)+.01;
        if(value>radius || value>=(costs.get(to)??Infinity))continue;
        costs.set(to,value);previous.set(to,id);queue.push(to);
      }
    }
    const route=[best];
    while(route[0]!==from) route.unshift(previous.get(route[0]!)!);
    return route;
  }
  function near(p:Point,yaw:number) {
    let best=-1,score=10;
    for(const [id,n] of nodes.entries()){
      const distance=dist(p,n.p);
      if(distance>=score || !n.next.length)continue;
      const s=sampleLane(n.lane,n.progress);
      if(Math.sin(yaw)*s.dx+Math.cos(yaw)*s.dz<.45)continue;
      best=id;score=distance;
    }
    return best;
  }
  return {
    point:(id:number)=>nodes[id]!.p,
    route:(p:Point,yaw:number,target:Point)=>find(near(p,yaw),target),
    spawn(target:Point,player:Point,view:Bounds) {
      // Only consider local off-camera lane origins, facing the dispatch area.
      const options=nodes.flatMap((n,id)=>{
        const d=dist(target,n.p);
        if(n.crossing || n.lane.kind==='connector' || d<31 || d>82 || dist(player,n.p)>94 ||
          !offscreen(n.p,view,8) || id%3!==0 || !n.next.length) return [];
        const {dx,dz}=sampleLane(n.lane,n.progress);
        if((target.x-n.p.x)*dx+(target.z-n.p.z)*dz<8)return [];
        return [{id,d,yaw:Math.atan2(dx,dz)}];
      }).sort((a,b)=>a.d-b.d).slice(0,16);
      return options.flatMap(({id,d,yaw})=>{
        const route=find(id,target);
        const end=nodes[route.at(-1)??id]!.p, gap=dist(end,target);
        return route.length>3 && gap<Math.min(32,d*.67) ? [{position:nodes[id]!.p,yaw,route,gap,d}]:[];
      }).sort((a,b)=>(a.gap*2+a.d)-(b.gap*2+b.d)).slice(0,3);
    },
    departure(p:Point,yaw:number) {
      const start=near(p,yaw);
      if(start<0)return [];
      const route=[start];
      while(route.length<34){
        const n=nodes[route.at(-1)!]!;
        const next=n.next.find(id=>nodes[id]!.lane===n.lane);
        if(next===undefined)break;
        route.push(next);
      }
      return route;
    },
  };
}
