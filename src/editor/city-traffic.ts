import { originalDetailMesh } from './city-authored-art.ts';
import type { CityDocument, Placement } from './city.ts';
import type { EditorCatalog } from '../assets/catalog.ts';
import { cityGround } from './city-view-data.ts';
import { cityLaneGraph, joinedRoadView, roadDeckY, roadRoute, createCitySignalControl } from './city-road-network.ts';
import type { CityLane } from './city-road-network.ts';
import { lengths, project } from './city-road-profiles.ts';
import { footprintCorners, objectEntry } from './city-objects.ts';
import { chooseConnection } from '../traffic/connections.ts';
import type { Point } from '../world/island.ts';

/**
 * F139 bounded NPC traffic for the v2 city editor and Custom Map play.
 * Engine-free: cars follow the exact directed lanes and legal turns derived
 * by cityLaneGraph (F136), honour signal gates via the shared fixed-step
 * signal control, and never spawn autonomous pedestrians. The saved road
 * graph is only read; toggling or regenerating traffic never mutates it.
 */
export const CITY_TRAFFIC_MAX_CARS = 8;
export type CityTrafficCar = {
  id: string; laneId: string; x: number; y: number; z: number;
  yaw: number; speed: number; waiting: boolean; yielding:boolean;
};
export type TrafficBlocker = { x: number; z: number; radius: number };

type LanePath = { lane: CityLane; at: number[]; total: number; signature: string };
type Car = {
  id: string; path: LanePath; s: number; speed: number; hops: number;
  turn: { to: LanePath; node: string; points: Point[]; at: number[]; total: number; s: number; y0: number; y1: number } | undefined;
  deadWait: number;
};

const poseOn = (points: readonly Point[], at: readonly number[], s: number) => {
  const clamped = Math.max(0, Math.min(at.at(-1)!, s));
  let i = 1;
  while (i < at.length - 1 && at[i]! < clamped) i++;
  const a = points[i - 1]!, b = points[i]!;
  const span = Math.max(1e-6, at[i]! - at[i - 1]!), t = (clamped - at[i - 1]!) / span;
  return {
    x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t,
    yaw: Math.atan2(b.x - a.x, b.z - a.z),
  };
};

export function createCityTraffic(initial: CityDocument, options: { maxCars?: number } = {}) {
  const maxCars = Math.max(0, Math.min(16, options.maxCars ?? CITY_TRAFFIC_MAX_CARS));
  let doc = initial;
  let paths = new Map<string, LanePath>();
  let next = new Map<string, CityLane[]>();
  let turns = new Map<string, Point[]>();
  let circulating=new Set<string>(),entries=new Set<string>();
  let gates = new Map<string, { junction: string; movement: 'main' | 'side' }>();
  let routes = new Map<string, NonNullable<ReturnType<typeof roadRoute>>>();
  let signals = createCitySignalControl(initial);
  let cars: Car[] = [];
  let serial = 0;
  let disposed = false;

  function buildGraph(nextDoc: CityDocument) {
    doc = nextDoc;
    const graph = cityLaneGraph(nextDoc);
    paths = new Map(graph.lanes.map(lane => {
      const at = lengths(lane.points), total = at.at(-1)!;
      return [lane.id, {
        lane, at, total,
        signature: [...lane.points.flatMap(p=>[p.x,p.z]),total].map(n => n.toFixed(2)).join('/'),
      }];
    }));
    next = graph.next;circulating=graph.circulating;entries=graph.entries;
    turns = new Map(graph.turns.map(t => [t.id, t.points]));
    gates = new Map(graph.gates.map(g => [g.lane, { junction: g.junction, movement: g.movement }]));
    const joined = joinedRoadView(nextDoc);
    routes = new Map(joined.roadEdges.flatMap(edge => {
      const route = roadRoute(edge);
      return route ? [[edge.id, route] as const] : [];
    }));
    signals = createCitySignalControl(nextDoc);
  }

  // Entering drivers yield to a circulating car approaching the same
  // junction or already occupying its turn. The boundary check also
  // prevents a fast entry from slipping through in one fixed step.
  function mustYield(car:Car){
    if(!entries.has(car.path.lane.id))return false;
    const node=car.path.lane.to;
    return cars.some(other=>other!==car&&(
      other.turn?.node===node ||
      !other.turn&&circulating.has(other.path.lane.edgeId)&&other.path.lane.to===node&&
      other.path.total-other.s<Math.max(9,other.speed*1.6) ||
      !other.turn&&circulating.has(other.path.lane.edgeId)&&other.path.lane.from===node&&other.s<5
    ));
  }
  function heightAt(path: LanePath, p: Point): number {
    const route = routes.get(path.lane.edgeId);
    if (!route) return cityGround(doc, p).y + .075;
    const projected = project(route.points, p);
    return roadDeckY(doc, route, projected?.s ?? 0, p);
  }
  function carPose(car: Car) {
    if (car.turn) {
      const p = poseOn(car.turn.points, car.turn.at, car.turn.s);
      const t = car.turn.total > 0 ? car.turn.s / car.turn.total : 1;
      return { ...p, y: car.turn.y0 + (car.turn.y1 - car.turn.y0) * t };
    }
    const p = poseOn(car.path.lane.points, car.path.at, car.s);
    return { ...p, y: heightAt(car.path, p) };
  }
  function spawnable(path: LanePath, s: number): boolean {
    if (path.total < 14 || s < 3 || s > path.total - 3) return false;
    const p = poseOn(path.lane.points, path.at, s);
    const route = routes.get(path.lane.edgeId);
    if (!route?.profile.bridge && cityGround(doc, p).surface === 'water') return false;
    if (doc.spawn && Math.hypot(p.x - doc.spawn.x, p.z - doc.spawn.z) < 7) return false;
    return cars.every(car => {
      const q = carPose(car);
      return Math.hypot(p.x - q.x, p.z - q.z) >= 9;
    });
  }
  function topUp(): number {
    let added = 0;
    const candidates = [...paths.values()]
      .filter(p => p.total >= 14)
      .sort((a, b) => b.total - a.total || a.lane.id.localeCompare(b.lane.id));
    for (const path of candidates) {
      if (cars.length >= maxCars) break;
      // Deterministic spread along each lane; one car per spawn attempt.
      for (const fraction of [.25, .55, .8, .12]) {
        const s = path.total * fraction;
        if (!spawnable(path, s)) continue;
        cars.push({ id: 'city-traffic-' + serial++, path, s, speed: 0, hops: 0, turn: undefined, deadWait: 0 });
        added++;
        break;
      }
    }
    return added;
  }

  buildGraph(initial);
  topUp();

  return {
    get size() { return cars.length; },
    get laneCount() { return paths.size; },
    snapshot(): CityTrafficCar[] {
      return cars.map(car => {
        const p = carPose(car);
        return {
          id: car.id, laneId: car.turn ? car.turn.to.lane.id : car.path.lane.id,
          x: p.x, y: p.y, z: p.z, yaw: p.yaw,
          speed: car.speed, waiting: car.speed < .05, yielding:!car.turn&&car.path.total-car.s<9&&mustYield(car),
        };
      });
    },
    /**
     * Regenerate only the affected network after an edit: cars whose lane
     * geometry is unchanged keep driving; cars on changed/removed lanes are
     * dropped and the bounded fleet is topped up on the new graph.
     */
    updateDocument(nextDoc: CityDocument) {
      if (disposed) return { kept: 0, removed: 0, added: 0 };
      const before = cars;
      buildGraph(nextDoc);
      cars = [];
      let kept = 0;
      for (const car of before) {
        const laneId = car.turn ? car.turn.to.lane.id : car.path.lane.id;
        const signature = car.turn ? car.turn.to.signature : car.path.signature;
        const path = paths.get(laneId);
        if (!path || path.signature !== signature) continue;
        const s = car.turn ? 0 : Math.min(car.s, path.total - .01);
        if (s < 0) continue;
        cars.push({ ...car, path, s, turn: undefined, deadWait: 0 });
        kept++;
      }
      const added = topUp();
      return { kept, removed: before.length - kept, added };
    },
    step(dt: number, blockers: readonly TrafficBlocker[] = []) {
      if (disposed || !(dt > 0)) return;
      const stepSeconds = Math.min(dt, .1);
      const occupied = new Set(cars.flatMap(car => {
        const gate = gates.get(car.path.lane.id);
        return car.turn && gate ? [gate.junction] : [];
      }));
      signals.step(stepSeconds, occupied);
      const poses = cars.map(carPose);
      for (const [index, car] of cars.entries()) {
        const pose = poses[index]!;
        const cruise = Math.min(9, Math.max(2.5, car.path.lane.speed / 3.6 * .8));
        let target = car.turn ? Math.min(cruise, 3.2) : cruise;
        // Gap keeping against other cars and caller blockers (the player):
        // anything close ahead in the driving corridor slows/stops the car.
        const dx = Math.sin(pose.yaw), dz = Math.cos(pose.yaw);
        const ahead = (x: number, z: number, radius: number) => {
          const rx = x - pose.x, rz = z - pose.z;
          const forward = rx * dx + rz * dz, lateral = Math.abs(rx * dz - rz * dx);
          return forward > 0 && forward < 14 + radius && lateral < 1.7 + radius
            ? forward - radius : Infinity;
        };
        let gap = Infinity;
        for (const [other, q] of poses.entries()) {
          if (other === index) continue;
          const rival = cars[other]!;
          // Same-lane following only: crossing paths are governed by the
          // junction reservation below, not by mutual cone blocking.
          if (!car.turn && !rival.turn && rival.path.lane.id === car.path.lane.id && rival.s > car.s)
            gap = Math.min(gap, rival.s - car.s - 2.4);
          else if (car.turn && rival.turn && rival.turn.to.lane.id === car.turn.to.lane.id && rival.turn.s > car.turn.s)
            gap = Math.min(gap, rival.turn.s - car.turn.s - 2.4);
          else if (car.turn && !rival.turn && rival.path.lane.id === car.turn.to.lane.id)
            gap = Math.min(gap, (car.turn.total - car.turn.s) + rival.s - 2.4);
          void q;
        }
        for (const blocker of blockers)
          gap = Math.min(gap, ahead(blocker.x, blocker.z, blocker.radius));
        if (gap < 4.2) target = 0;
        else if (gap < 12) target = Math.min(target, cruise * (gap - 4.2) / 7.8);
        if (!car.turn) {
          const remaining = car.path.total - car.s;
          const gate = gates.get(car.path.lane.id);
          if (gate && remaining < 7 && !signals.allows(gate.junction, gate.movement))
            target = remaining <= 2.4 ? 0 : Math.min(target, Math.max(0, (remaining - 2.4) * .8));
          const outgoing = next.get(car.path.lane.id) ?? [];
          const reserved = cars.some(other => other !== car && other.turn?.node === car.path.lane.to);
          if ((reserved||mustYield(car)) && outgoing.length && remaining < 9)
            target = remaining <= 2.6 ? 0 : Math.min(target, Math.max(0, (remaining - 2.6) * .8));
          if (!outgoing.length && remaining < 6)
            target = remaining <= 3 ? 0 : Math.min(target, (remaining - 3) * .8);
          else if (remaining < 5) target = Math.min(target, 3.4);
        }
        car.speed += Math.max(-6 * stepSeconds, Math.min(2.6 * stepSeconds, target - car.speed));
        if (car.speed < .01 && target === 0) car.speed = 0;
        let travel = car.speed * stepSeconds;
        // Advance across lane -> legal turn -> next lane boundaries.
        for (let guard = 0; guard < 4 && travel > 0; guard++) {
          if (car.turn) {
            const left = car.turn.total - car.turn.s;
            if (travel < left) { car.turn.s += travel; travel = 0; }
            else {
              travel -= left;
              car.path = car.turn.to; car.s = 0; car.turn = undefined;
            }
            continue;
          }
          const left = car.path.total - car.s;
          if (travel < left) { car.s += travel; travel = 0; continue; }
          const outgoing = next.get(car.path.lane.id) ?? [];
          if(mustYield(car)||(entries.has(car.path.lane.id)||circulating.has(car.path.lane.edgeId))&&cars.some(other=>other!==car&&other.turn?.node===car.path.lane.to)){car.s=Math.max(0,car.path.total-.1);car.speed=0;break;}
          const chosen = chooseConnection(outgoing, index, car.hops);
          if (!chosen) { car.s = Math.max(0, car.path.total - 3); travel = 0; break; }
          travel -= left; car.hops++;
          const to = paths.get(chosen.id)!;
          const points = turns.get(car.path.lane.id + '>' + chosen.id)
            ?? [car.path.lane.points.at(-1)!, chosen.points[0]!];
          const at = lengths(points);
          car.turn = {
            to, node: car.path.lane.to, points, at, total: at.at(-1)!, s: 0,
            y0: heightAt(car.path, points[0]!), y1: heightAt(to, points.at(-1)!),
          };
          car.s = car.path.total;
          if (car.turn.total < .01) { car.path = to; car.s = 0; car.turn = undefined; }
        }
        // One-way dead end: wait, then recycle onto another legal lane
        // instead of reversing against the authored direction.
        const outgoing = next.get(car.path.lane.id) ?? [];
        if (!car.turn && !outgoing.length && car.path.total - car.s <= 3.05 && car.speed === 0) {
          car.deadWait += stepSeconds;
          if (car.deadWait > 2) {
            cars.splice(index, 1);
            topUp();
            break;
          }
        } else car.deadWait = 0;
      }
    },
    /** Immediate stop and disposal; the saved graph is untouched. */
    dispose() {
      disposed = true;
      cars = [];
      paths.clear(); next.clear(); turns.clear(); gates.clear(); routes.clear();
    },
  };
}
export type CityTraffic = ReturnType<typeof createCityTraffic>;

/** Validated Custom Map spawn: dry, gentle, clear of placed footprints. */
export function validateCitySpawn(doc: CityDocument, catalog: EditorCatalog):
  { ok: true; point: Point; y: number } | { ok: false; error: string } {
  if (!doc.spawn) return { ok: false, error: 'Set a start point first (Terrain → Start point).' };
  const ground = cityGround(doc, doc.spawn);
  if (ground.surface === 'water') return { ok: false, error: 'The start point is in water. Move it onto dry land.' };
  for (const [dx, dz] of [[.6, 0], [-.6, 0], [0, .6], [0, -.6]] as const) {
    const sample = cityGround(doc, { x: doc.spawn.x + dx, z: doc.spawn.z + dz });
    if (sample.surface === 'water' || Math.abs(sample.y - ground.y) > .8)
      return { ok: false, error: 'The start point needs flatter dry ground around it.' };
  }
  for (const placement of doc.placements) {
    if (placement.role === 'actor-marker') continue;
    if(placement.authored?.detail){
      const [minX,maxX,minZ,maxZ]=placement.authored.detail.bounds, p=doc.spawn;
      if(p.x<placement.point.x+minX-.6||p.x>placement.point.x+maxX+.6||p.z<placement.point.z+minZ-.6||p.z>placement.point.z+maxZ+.6)continue;
      const shape=originalDetailMesh(placement).collider;
      if(shape)for(let i=0;i<shape.vertices.length;i+=9){
        const [ax,ay,az,bx,by,bz,cx,cy,cz]=Array.from(shape.vertices.subarray(i,i+9)) as [number,number,number,number,number,number,number,number,number];
        if(Math.max(ay,by,cy)<ground.y+.25||Math.min(ay,by,cy)>ground.y+1.9)continue;
        if(project([{x:ax,z:az},{x:bx,z:bz},{x:cx,z:cz},{x:ax,z:az}],p)?.d!<=.55)
          return {ok:false,error:'The start point is against an authored site solid. Move it clear.'};
      }
      continue;
    }
    if(placement.authored?.collisionBoxes){
      const dx=doc.spawn.x-placement.point.x,dz=doc.spawn.z-placement.point.z,c=Math.cos(placement.yaw),s=Math.sin(placement.yaw),x=(dx*c-dz*s)/placement.scale,z=(dx*s+dz*c)/placement.scale;
      if(placement.authored.collisionBoxes.some(b=>placement.authored!.baseY+b.max[1]*placement.scale>ground.y+.22&&placement.authored!.baseY+b.min[1]*placement.scale<ground.y+1.9&&x>=b.min[0]-.55&&x<=b.max[0]+.55&&z>=b.min[2]-.55&&z<=b.max[2]+.55))
        return {ok:false,error:'The start point is inside a placed object. Move it clear.'};
      continue;
    }
    const corners = footprintCorners(catalog, placement);
    const inside = [1, -1].some(sign => corners.every((corner, i) => {
      const following = corners[(i + 1) % 4]!;
      return sign * ((following.x - corner.x) * (doc.spawn!.z - corner.z)
        - (following.z - corner.z) * (doc.spawn!.x - corner.x)) >= -.35;
    }));
    if (inside) return { ok: false, error: 'The start point is inside a placed object. Move it clear.' };
  }
  return { ok: true, point: { ...doc.spawn }, y: ground.y };
}

export type PlayPlacementKind = 'drivable' | 'solid' | 'visual' | 'inert';
/**
 * Gameplay compatibility of a placed object in Custom Map play. Land
 * vehicles (parked or vehicle-spawn) are drivable; source-mesh catalog
 * families get footprint collision; actor markers stay inert metadata (no
 * autonomous pedestrians); boats/aircraft render as placed but are not
 * operable in F139.
 */
export function playPlacementKind(catalog: EditorCatalog, placement: Placement): PlayPlacementKind {
  if (placement.role === 'actor-marker') return 'inert';
  const entry = objectEntry(catalog, placement.assetId);
  if (!entry) return 'visual';
  if (entry.category === 'vehicles/land' && entry.dimensions[0] >= 1.8 && (!placement.authored||placement.role==='vehicle-spawn')) return 'drivable';
  const profile = entry.placementProfiles.find(p => p.role === placement.role)
    ?? entry.placementProfiles[0];
  return profile && profile.collision.kind !== 'none' ? 'solid' : 'visual';
}
