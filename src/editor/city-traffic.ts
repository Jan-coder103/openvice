import { originalDetailMesh } from './city-authored-art.ts';
import type { CityDocument, Placement } from './city.ts';
import type { EditorCatalog } from '../assets/catalog.ts';
import { cityGround } from './city-view-data.ts';
import { cityLaneGraph, joinedRoadView, roadDeckY, roadRoute, createCitySignalControl } from './city-road-network.ts';
import type { CityLane } from './city-road-network.ts';
import { carriageHalf, lengths, project } from './city-road-profiles.ts';
import { objectEntry } from './city-objects.ts';
import { createCitySolidIndex, createCitySupportIndex } from './city-support.ts';
import type { CitySolidIndex, CitySupportIndex } from './city-support.ts';
import { chooseConnection } from '../traffic/connections.ts';
import { trafficVariant, TRAFFIC_VEHICLES } from '../traffic/fleet.ts';
import { advanceTravel, authoredCruise, boxPenetration, conflictStripDistance,
  corridorClearAhead, createManeuverBrain, createManeuverBudget, cruiseSpeed,
  decideSpeed, frontClearanceFor, gateStopOffset, honkDecision,
  JUNCTION_STOP_GAP, junctionPathClear, maneuverBrainStep,
  maneuverCommand, passableBlocker } from '../traffic/lane-controller.ts';
import type { LaneObstacle, ManeuverBrain } from '../traffic/lane-controller.ts';
import { createJunctionControl, GATE_REQUEST_DISTANCE } from '../traffic/junctions.ts';
import type { JunctionApproach } from '../traffic/junctions.ts';
import { planBypass, reactionPose } from '../traffic/reactions.ts';
import type { ReactionCursor, ReactionPath } from '../traffic/reactions.ts';
import type { SignalVisual } from '../traffic/signals.ts';
import type { Bounds, Point } from '../world/island.ts';
import { vehicleDefinitionFor } from '../vehicles/definitions.ts';

/**
 * F139 bounded NPC traffic for the v2 city editor and Custom Map play,
 * expanded by F148 to the shared fleet/variant policy, player-near
 * spawn/despawn in play and animated signal heads. This is only the
 * kinematic adapter: every driving decision (speed/gap/gate/yield
 * profile, honk, bypass timing and planning, junction reservation)
 * is the shared lane controller's (src/traffic/lane-controller.ts),
 * identical to the original world; this file supplies the authored
 * lane graph, signal/yield permission, corridor clearance and
 * admission/preview seeding as data. Junction stop/commit/painted
 * geometry, reservation release and oriented-footprint clearance
 * are the shared core's, identical to the original world. The
 * saved road graph is only
 * read; toggling or regenerating traffic never mutates it. Cap
 * matches the original traffic cap (10); Pixel frame tail decides
 * acceptance, no silent density cut.
 */
export const CITY_TRAFFIC_MAX_CARS = 10;
export type CityTrafficCar = {
  id: string; laneId: string; x: number; y: number; z: number;
  yaw: number; speed: number; waiting: boolean; yielding:boolean;
  /** Shared fleet variant 0-6 (see traffic/fleet.ts). */
  variant: number;
  /** Held by a honk-tagged blocker ahead; audio honks after 3 s. */
  honkBlocked: boolean;
};
export type TrafficBlocker = {
  x: number; z: number; radius: number; honk?: boolean;
  /** Oriented footprint; radius alone is the small-actor disc.
   * `y` is the footprint centre height, never flattened to the
   * road plane, so a deck and the road under it stay separate. */
  halfWidth?: number; halfLength?: number; yaw?: number;
  y?: number; halfHeight?: number;
};
/** Model-size-aware half extents at the .84 traffic art scale. */
export const trafficHalfExtents = (variant: number) => {
  const size = TRAFFIC_VEHICLES[variant]?.size ?? [2, 1.8, 5];
  return { halfWidth: size[0] * .42, halfLength: size[2] * .42,
    halfHeight: size[1] * .42 };
};

type LanePath = { lane: CityLane; at: number[]; total: number; signature: string;
  /** Conflict-footprint edge before the lane end / after its start,
   * from the incident carriageway strips (shared geometry). */
  entry: number; exit: number; priority: number };
type Car = {
  id: string; path: LanePath; s: number; speed: number; hops: number;
  variant: number; honkBlocked: boolean; serialNum: number;
  brain: ManeuverBrain;
  maneuver: { path: ReactionPath; cursor: ReactionCursor } | undefined;
  /** Monotonic travel odometer: junction gate enter/exit are
   * expressed in it, so a reservation stays comparable across
   * segment boundaries until the vehicle fully clears. */
  odo: number;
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

export function createCityTraffic(initial: CityDocument,
    options: { maxCars?: number; mode?: 'preview' | 'play' } = {}) {
  // Editor preview seeds a global spread; play admission is separate
  // and only ever spawns offscreen near the player (update()).
  const playMode = options.mode === 'play';
  const maxCars = Math.max(0, Math.min(16, options.maxCars ?? CITY_TRAFFIC_MAX_CARS));
  let doc = initial;
  let paths = new Map<string, LanePath>();
  let next = new Map<string, CityLane[]>();
  let turns = new Map<string, Point[]>();
  let circulating=new Set<string>(),entries=new Set<string>();
  let gates = new Map<string, { junction: string; movement: 'main' | 'side' }>();
  let junctionPoints = new Map<string, Point>();
  let routes = new Map<string, NonNullable<ReturnType<typeof roadRoute>>>();
  let signals = createCitySignalControl(initial);
  // Same junction reservation control as the original world: signal
  // permission and roundabout yield are adapter data (mayEnter),
  // grant/priority/starvation decisions are the shared control's.
  let control = createJunctionControl(() => true);
  const budget = createManeuverBudget();
  let cars: Car[] = [];
  let serial = 0;
  let disposed = false;
  let seconds = 0, lastAdmission = -1, lastAdmissionAt: Point | null = null;
  let lastPlayer: Point | null = null, lastView: Bounds | null = null;
  let snapshotCache: CityTrafficCar[] | null = null;
  type Candidate = { path: LanePath; s: number; x: number; z: number; yaw: number };
  let candidateIndex = new Map<string, Candidate[]>();

  function buildGraph(nextDoc: CityDocument) {
    doc = nextDoc;
    const graph = cityLaneGraph(nextDoc);
    const joined = joinedRoadView(nextDoc);
    junctionPoints = new Map(joined.roadNodes.map(node => [node.id, node.point]));
    routes = new Map(joined.roadEdges.flatMap(edge => {
      const route = roadRoute(edge);
      return route ? [[edge.id, route] as const] : [];
    }));
    // Incident carriageway strips per node, as adapter geometry data
    // for the shared conflict-footprint derivation. The arm that
    // continues the own road is not a crossing strip; the opposite
    // arm of a crossing road keeps its strip either way.
    type Strip = { edgeId: string; dx: number; dz: number; halfWidth: number };
    const stripsAt = new Map<string, Strip[]>();
    for (const edge of joined.roadEdges) {
      const route = routes.get(edge.id);
      if (!route) continue;
      for (const [nodeId, from, to] of [
        [edge.from, route.points[0]!, route.points[1]!],
        [edge.to, route.points.at(-1)!, route.points.at(-2)!],
      ] as const) {
        const length = Math.hypot(to.x - from.x, to.z - from.z) || 1;
        const list = stripsAt.get(nodeId) ?? [];
        list.push({ edgeId: edge.id, dx: (to.x - from.x) / length,
          dz: (to.z - from.z) / length,
          halfWidth: carriageHalf(route.profile) });
        stripsAt.set(nodeId, list);
      }
    }
    const footprint = (lane: CityLane, atStart: boolean) => {
      const points = lane.points;
      const point = atStart ? points[0]! : points.at(-1)!;
      const other = atStart ? points[1]! : points.at(-2)!;
      const length = Math.hypot(point.x - other.x, point.z - other.z) || 1;
      const dir = atStart
        ? { dx: (other.x - point.x) / length, dz: (other.z - point.z) / length }
        : { dx: (point.x - other.x) / length, dz: (point.z - other.z) / length };
      const nodeId = atStart ? lane.from : lane.to;
      const node = junctionPoints.get(nodeId) ?? point;
      const strips = (stripsAt.get(nodeId) ?? []).filter(strip =>
        strip.edgeId !== lane.edgeId
        && strip.dx * dir.dx + strip.dz * dir.dz <= .85);
      return conflictStripDistance(point, dir, node, strips, atStart ? 1 : -1);
    };
    paths = new Map(graph.lanes.map(lane => {
      const at = lengths(lane.points), total = at.at(-1)!;
      const profile = routes.get(lane.edgeId)?.profile;
      return [lane.id, {
        lane, at, total,
        signature: [...lane.points.flatMap(p=>[p.x,p.z]),total].map(n => n.toFixed(2)).join('/'),
        entry: footprint(lane, false), exit: footprint(lane, true),
        // Circulating traffic outranks an entering avenue, which
        // outranks a local street: road-class data, shared ordering.
        priority: profile?.id === 'roundabout' ? 3 : lane.speed >= 50 ? 2 : 1,
      }];
    }));
    next = graph.next;circulating=graph.circulating;entries=graph.entries;
    turns = new Map(graph.turns.map(t => [t.id, t.points]));
    gates = new Map(graph.gates.map(g => [g.lane, { junction: g.junction, movement: g.movement }]));
    signals = createCitySignalControl(nextDoc);
    // Roundabout yield is explicit approach reservation, not a
    // missing obstacle yaw: an uncommitted entry grant is revoked
    // when circulating traffic approaches (the shared control only
    // revokes before the stop-line commit point, so a committed
    // entry is never stranded in the circulating path), and a
    // signal turning red revokes the same way, as in the original.
    const allowed = (approach: JunctionApproach) => {
      const car = cars.find(c => c.id === approach.actor);
      return !!car && !mustYield(car)
        && (!approach.movement
          || signals.allows(approach.gate.id, approach.movement));
    };
    control = createJunctionControl(allowed, allowed);
    // Spatial candidate index: admission scans only cells near the
    // player, never the whole graph per fixed step.
    candidateIndex = new Map();
    for (const path of paths.values()) {
      if (path.total < 14) continue;
      for (let s = 6; s < path.total - 6; s += 9) {
        const pose = poseOn(path.lane.points, path.at, s);
        const key = Math.floor(pose.x / 32) + ':' + Math.floor(pose.z / 32);
        const list = candidateIndex.get(key) ?? [];
        list.push({ path, s, x: pose.x, z: pose.z, yaw: pose.yaw });
        candidateIndex.set(key, list);
      }
    }
    snapshotCache = null;
  }

  // Entering drivers yield to a circulating car approaching the same
  // junction or already occupying its turn. The boundary check also
  // prevents a fast entry from slipping through in one fixed step.
  function mustYield(car:Car){
    if(!entries.has(car.path.lane.id))return false;
    const node=car.path.lane.to;
    const mine=trafficHalfExtents(car.variant);
    return cars.some(other=>other!==car&&(
      other.turn?.node===node ||
      !other.turn&&circulating.has(other.path.lane.edgeId)&&other.path.lane.to===node&&
      other.path.total-other.s<Math.max(13,other.speed*2.2
        +mine.halfLength+trafficHalfExtents(other.variant).halfLength) ||
      !other.turn&&circulating.has(other.path.lane.edgeId)&&other.path.lane.from===node&&other.s<9
    ));
  }
  function heightAt(path: LanePath, p: Point): number {
    const route = routes.get(path.lane.edgeId);
    if (!route) return cityGround(doc, p).y + .075;
    const projected = project(route.points, p);
    return roadDeckY(doc, route, projected?.s ?? 0, p);
  }
  function carPose(car: Car) {
    if (car.maneuver) {
      const p = reactionPose(car.maneuver.path, car.maneuver.cursor);
      return { ...p, y: heightAt(car.path, p) };
    }
    if (car.turn) {
      const p = poseOn(car.turn.points, car.turn.at, car.turn.s);
      const t = car.turn.total > 0 ? car.turn.s / car.turn.total : 1;
      return { ...p, y: car.turn.y0 + (car.turn.y1 - car.turn.y0) * t };
    }
    const p = poseOn(car.path.lane.points, car.path.at, car.s);
    return { ...p, y: heightAt(car.path, p) };
  }
  const variantFor = (s: number, dense: boolean) =>
    trafficVariant(serial * 37 + Math.floor(s) * 13, dense,
      serial + Math.floor(s / 16));
  function spawnCar(path: LanePath, s: number, dense: boolean) {
    cars.push({
      id: 'city-traffic-' + serial, path, s, speed: 0, hops: 0,
      variant: variantFor(s, dense), serialNum: serial,
      honkBlocked: false, brain: createManeuverBrain(), maneuver: undefined,
      odo: 0, turn: undefined, deadWait: 0,
    });
    serial++;
    snapshotCache = null;
  }
  function spawnable(path: LanePath, s: number, dense = false,
      blockers: readonly TrafficBlocker[] = []): boolean {
    if (path.total < 14 || s < 3 || s > path.total - 3) return false;
    const p = poseOn(path.lane.points, path.at, s);
    const route = routes.get(path.lane.edgeId);
    if (!route?.profile.bridge && cityGround(doc, p).surface === 'water') return false;
    if (doc.spawn && Math.hypot(p.x - doc.spawn.x, p.z - doc.spawn.z) < 7) return false;
    const mine = trafficHalfExtents(variantFor(s, dense));
    // Never materialise inside a junction footprint, on its stop
    // line, or in the exit room a reservation owner needs to clear
    // the box and stop behind a queue.
    if (s <= path.exit + frontClearanceFor(mine.halfLength)
        + 2 * mine.halfLength + .5) return false;
    if (s >= path.total - path.entry - JUNCTION_STOP_GAP
        - mine.halfLength) return false;
    // Real front/rear extents: a bus needs bus room, not a constant.
    if (!cars.every(car => {
      const q = carPose(car), other = trafficHalfExtents(car.variant);
      return Math.hypot(p.x - q.x, p.z - q.z)
        >= mine.halfLength + other.halfLength + 2.5;
    })) return false;
    return blockers.every(blocker =>
      Math.hypot(p.x - blocker.x, p.z - blocker.z)
        >= mine.halfLength + (blocker.halfLength ?? blocker.radius) + 1.5);
  }
  function topUp(): number {
    let added = 0;
    const candidates = [...paths.values()]
      .filter(p => p.total >= 14)
      .sort((a, b) => b.total - a.total || a.lane.id.localeCompare(b.lane.id));
    for (const path of candidates) {
      if (cars.length >= maxCars) break;
      for (const fraction of [.25, .55, .8, .12]) {
        const s = path.total * fraction;
        if (!spawnable(path, s)) continue;
        spawnCar(path, s, false);
        added++;
        break;
      }
    }
    return added;
  }

  buildGraph(initial);
  if (!playMode) topUp();

  return {
    get size() { return cars.length; },
    get laneCount() { return paths.size; },
    snapshot(): CityTrafficCar[] {
      if (snapshotCache) return snapshotCache;
      return snapshotCache = cars.map(car => {
        const p = carPose(car);
        return {
          id: car.id, laneId: car.turn ? car.turn.to.lane.id : car.path.lane.id,
          x: p.x, y: p.y, z: p.z, yaw: p.yaw,
          speed: car.speed, waiting: car.speed < .05, yielding:!car.turn&&car.path.total-car.s<9&&mustYield(car),
          variant: car.variant, honkBlocked: car.honkBlocked,
        };
      });
    },
    /**
     * F148 player-near residency for play: far off-screen cars recycle
     * to lanes 34-85 m from the player, outside the view. Editor
     * preview never calls this and keeps the global spread.
     */
    update(player: Point, view: Bounds, dense = false,
        admission: {
          ready?: (point: Point, radius: number) => boolean;
          blockers?: readonly TrafficBlocker[];
        } = {}) {
      if (disposed) return;
      lastPlayer = player; lastView = view;
      const inView = (p: Point, pad: number) =>
        p.x >= view.min.x - pad && p.x <= view.max.x + pad
        && p.z >= view.min.z - pad && p.z <= view.max.z + pad;
      const before = cars.length;
      cars = cars.filter(car => {
        const p = carPose(car);
        return Math.hypot(p.x - player.x, p.z - player.z) <= 110 || inView(p, 16);
      });
      if (cars.length !== before) snapshotCache = null;
      if (cars.length >= maxCars) return;
      // Admission cadence: at most 4 scans/s, unless the player
      // teleported far since the last scan.
      const moved = lastAdmissionAt
        ? Math.hypot(player.x - lastAdmissionAt.x, player.z - lastAdmissionAt.z) : Infinity;
      if (seconds - lastAdmission < .25 && moved < 20) return;
      lastAdmission = seconds; lastAdmissionAt = { ...player };
      const candidates: { path: LanePath; s: number; d: number }[] = [];
      const cell = 32, reach = Math.ceil(85 / cell);
      const cx = Math.floor(player.x / cell), cz = Math.floor(player.z / cell);
      for (let ix = cx - reach; ix <= cx + reach; ix++)
        for (let iz = cz - reach; iz <= cz + reach; iz++)
          for (const candidate of candidateIndex.get(ix + ':' + iz) ?? []) {
            const d = Math.hypot(candidate.x - player.x, candidate.z - player.z);
            if (d < 34 || d > 85 || inView(candidate, 10)) continue;
            const dx = Math.sin(candidate.yaw), dz = Math.cos(candidate.yaw);
            if ((player.x - candidate.x) * dx + (player.z - candidate.z) * dz < 8) continue;
            const extents = trafficHalfExtents(variantFor(candidate.s, dense));
            if (admission.ready
              && !admission.ready(candidate, extents.halfLength + 1)) continue;
            if (!spawnable(candidate.path, candidate.s, dense, admission.blockers))
              continue;
            candidates.push({ path: candidate.path, s: candidate.s, d });
          }
      candidates.sort((a, b) => a.d - b.d);
      for (const candidate of candidates) {
        if (cars.length >= maxCars) break;
        if (cars.some(car => {
          const q = carPose(car);
          const p = poseOn(candidate.path.lane.points, candidate.path.at, candidate.s);
          const mine = trafficHalfExtents(variantFor(candidate.s, dense));
          const other = trafficHalfExtents(car.variant);
          return Math.hypot(p.x - q.x, p.z - q.z)
            < mine.halfLength + other.halfLength + 11;
        })) continue;
        spawnCar(candidate.path, candidate.s, dense);
      }
    },
    /**
     * Animated signal heads at gated lane ends near the player, in
     * the shared SignalVisual shape the original signal art consumes.
     * Pole sits right of the stop line on the lane's own support.
     */
    signalVisuals(player: Point, view: Bounds): SignalVisual[] {
      // Canonical identity: one head per existing traffic-light
      // placement (road furniture, manual, original copy). The pole
      // is that placement's own art/collision; we only light bulbs
      // on it, grouped by approach movement. Suppressed placements
      // simply do not exist, so no head is recreated for them.
      const heads: SignalVisual[] = [];
      const angleDiff = (a: number, b: number) =>
        Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
      for (const placement of doc.placements) {
        if (placement.assetId !== 'traffic-light-5e5ae6'
          || placement.role === 'actor-marker') continue;
        const at = placement.point;
        if (Math.hypot(at.x - player.x, at.z - player.z) > 70
          && !(at.x >= view.min.x - 12 && at.x <= view.max.x + 12
            && at.z >= view.min.z - 12 && at.z <= view.max.z + 12)) continue;
        // Nearest gated junction this placement can serve.
        let best: { junction: string; movement: 'main' | 'side';
          score: number; lanes: LanePath[] } | null = null;
        const byGroup = new Map<string, LanePath[]>();
        for (const [laneId, gate] of gates) {
          const path = paths.get(laneId);
          if (!path) continue;
          const key = gate.junction + '/' + gate.movement;
          const list = byGroup.get(key) ?? [];
          list.push(path); byGroup.set(key, list);
        }
        for (const [key, lanes] of byGroup) {
          const [junction, movement] = key.split('/') as [string, 'main' | 'side'];
          const centre = junctionPoints.get(junction);
          if (!centre || Math.hypot(at.x - centre.x, at.z - centre.z) > 22) continue;
          for (const path of lanes) {
            const end = poseOn(path.lane.points, path.at, path.total - 1);
            // Head faces the incoming approach it controls.
            const facing = angleDiff(placement.yaw, end.yaw + Math.PI);
            const score = facing * 10
              + Math.hypot(at.x - centre.x, at.z - centre.z) * .05;
            if (!best || score < best.score)
              best = { junction, movement, score, lanes };
          }
        }
        if (!best || best.score > 12) continue;
        const centre = junctionPoints.get(best.junction)!;
        const sideLanes = best.lanes.filter(path => {
          const end = poseOn(path.lane.points, path.at, path.total - 1);
          return (end.x - centre.x) * (at.x - centre.x)
            + (end.z - centre.z) * (at.z - centre.z) > -4;
        });
        const stopLanes = sideLanes.length ? sideLanes : best.lanes;
        heads.push({
          id: placement.id, junction: best.junction, movement: best.movement,
          x: at.x, z: at.z, y: cityGround(doc, at).y + .075,
          yaw: placement.yaw, pole: false,
          // Stop lines sit back from the junction box, across the
          // approach lanes of this movement only.
          stops: stopLanes.map(path => {
            // Painted line from the same footprint geometry as the
            // real stop position: entry edge minus the shared gap.
            const stop = poseOn(path.lane.points, path.at,
              Math.max(0, path.total - path.entry - JUNCTION_STOP_GAP));
            return { x: stop.x, z: stop.z, yaw: stop.yaw, width: 2.6,
              y: heightAt(path, stop) };
          }),
          color: signals.color(best.junction, best.movement),
        });
      }
      return heads;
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
        cars.push({ ...car, path, s, turn: undefined, deadWait: 0, maneuver: undefined });
        kept++;
      }
      const added = playMode ? 0 : topUp();
      snapshotCache = null;
      return { kept, removed: before.length - kept, added };
    },
    step(dt: number, blockers: readonly TrafficBlocker[] = []) {
      if (disposed || !(dt > 0)) return;
      const stepSeconds = Math.min(dt, .1);
      seconds += stepSeconds;
      snapshotCache = null;
      budget.cooldown = Math.max(0, budget.cooldown - stepSeconds);
      const poses = cars.map(carPose);
      // Latest accepted poses, updated as each car moves, for the
      // physical movement validation below.
      const currentPoses = [...poses];
      type Obs = LaneObstacle & { owner?: string };
      // Real oriented footprints with centre height, exactly as the
      // original residency builds them. A yielding car now stops
      // clear of the conflict footprint, so its real yaw no longer
      // pulls it into the circulating car's corridor.
      const carObstacles: Obs[] = cars.map((car, i) => {
        const p = poses[i]!, extents = trafficHalfExtents(car.variant);
        return { x: p.x, z: p.z, ...extents, yaw: p.yaw,
          y: p.y + extents.halfHeight, owner: car.id,
          vx: Math.sin(p.yaw) * car.speed, vz: Math.cos(p.yaw) * car.speed };
      });
      const blockerObstacles: Obs[] = blockers.map(blocker => ({
        x: blocker.x, z: blocker.z,
        halfWidth: blocker.halfWidth ?? blocker.radius,
        halfLength: blocker.halfLength ?? blocker.radius,
        ...(blocker.yaw !== undefined ? { yaw: blocker.yaw } : {}),
        ...(blocker.y !== undefined ? { y: blocker.y } : {}),
        ...(blocker.halfHeight !== undefined
          ? { halfHeight: blocker.halfHeight } : {}),
        honk: !!blocker.honk, small: blocker.radius < 1,
      }));
      // Worst physical penetration of a pose against every other
      // vehicle/blocker footprint at the same height.
      const penetrationAt = (car: Car, pose: { x: number; y: number;
          z: number; yaw: number }) => {
        const mine = trafficHalfExtents(car.variant);
        const box = { x: pose.x, z: pose.z, yaw: pose.yaw,
          halfWidth: mine.halfWidth, halfLength: mine.halfLength,
          y: pose.y + mine.halfHeight, halfHeight: mine.halfHeight };
        let worst = 0;
        for (const [i, other] of cars.entries()) {
          if (other === car) continue;
          const q = currentPoses[i]!;
          const extents = trafficHalfExtents(other.variant);
          worst = Math.max(worst, boxPenetration(box, {
            x: q.x, z: q.z, yaw: q.yaw, halfWidth: extents.halfWidth,
            halfLength: extents.halfLength,
            y: q.y + extents.halfHeight, halfHeight: extents.halfHeight,
          }));
        }
        for (const obstacle of blockerObstacles)
          worst = Math.max(worst, boxPenetration(box,
            { ...obstacle, yaw: obstacle.yaw ?? pose.yaw }));
        return worst;
      };
      const obstaclesFor = (car: Car): Obs[] =>
        [...carObstacles.filter(o => o.owner !== car.id), ...blockerObstacles];

      // Junction reservation: same control, grant and stop semantics
      // as the original world. Gate enter is the conflict-footprint
      // edge before the node, exit the footprint edge beyond the
      // chosen connector, both in odometer coordinates; the
      // reservation is held until the complete vehicle clears.
      signals.step(stepSeconds,
        new Set(control.snapshot().owners.map(owner => owner.id)));
      const active = new Map<string, number>();
      const requests: JunctionApproach[] = [];
      for (const [index, car] of cars.entries()) {
        active.set(car.id, car.odo);
        const outgoing = next.get(car.path.lane.id) ?? [];
        const enterAt = car.path.total - car.path.entry;
        if (car.turn || car.maneuver || !outgoing.length
          || enterAt - car.s > GATE_REQUEST_DISTANCE) continue;
        const pose = poses[index]!;
        const dir = { dx: Math.sin(pose.yaw), dz: Math.cos(pose.yaw) };
        const mine = trafficHalfExtents(car.variant);
        if (!corridorClearAhead({ ...pose, y: pose.y + mine.halfHeight },
          dir, mine.halfWidth, obstaclesFor(car), enterAt - car.s + 1,
          mine.halfHeight)) continue;
        const gate = gates.get(car.path.lane.id);
        const chosen = chooseConnection(outgoing, car.serialNum, car.hops)!;
        const chosenPath = paths.get(chosen.id)!;
        const turnPoints = turns.get(car.path.lane.id + '>' + chosen.id)
          ?? [car.path.lane.points.at(-1)!, chosen.points[0]!];
        const turnTotal = lengths(turnPoints).at(-1)!;
        // Proposed movement, validated as a swept corridor: stop
        // line through the connector to the exit clear point, with
        // room to stop behind an exit queue, rear already clear.
        const movement: Point[] = [];
        const from = Math.max(car.s, enterAt - gateStopOffset(mine.halfLength));
        for (let at = from; at < car.path.total; at += 2)
          movement.push(poseOn(car.path.lane.points, car.path.at, at));
        movement.push(...turnPoints);
        const clearEnd = Math.min(chosenPath.total,
          chosenPath.exit + frontClearanceFor(mine.halfLength)
            + JUNCTION_STOP_GAP);
        for (let at = 2; at < clearEnd; at += 2)
          movement.push(poseOn(chosen.points, chosenPath.at, at));
        movement.push(poseOn(chosen.points, chosenPath.at, clearEnd));
        const exitOpen = junctionPathClear(movement, mine.halfWidth,
          mine.halfLength, obstaclesFor(car), .25,
          pose.y + mine.halfHeight, mine.halfHeight);
        requests.push({
          actor: car.id, serial: car.serialNum,
          gate: { id: car.path.lane.to,
            enter: car.odo + enterAt - car.s,
            exit: car.odo + car.path.total - car.s + turnTotal
              + chosenPath.exit,
            priority: car.path.priority },
          progress: car.odo, exitOpen,
          commitDistance: gateStopOffset(mine.halfLength),
          clearance: mine.halfLength + JUNCTION_STOP_GAP,
          ...(gate ? { movement: gate.movement } : {}),
        });
      }
      control.step(requests, active, stepSeconds);

      // Corridor clearance hook for the shared bypass planner:
      // carriageway/deck bounds, opposing-lane boundary, water,
      // height and every nearby footprint, exactly the data this
      // adapter can validate. The planner/decision are the core's.
      const clearHook = (car: Car) => (point: Point, yaw: number): boolean => {
        const route = routes.get(car.path.lane.edgeId);
        if (!route) return false;
        const mine = trafficHalfExtents(car.variant);
        const projected = project(route.points, point);
        if (!projected) return false;
        const signed = (point.x - projected.point.x) * projected.dz
          - (point.z - projected.point.z) * projected.dx;
        const lanePoint = poseOn(car.path.lane.points, car.path.at,
          Math.min(car.path.total, projected.s));
        const laneSigned = (lanePoint.x - projected.point.x) * projected.dz
          - (lanePoint.z - projected.point.z) * projected.dx;
        if (Math.abs(signed) > carriageHalf(route.profile) - mine.halfWidth - .12)
          return false;
        if (route.profile.forward > 0 && route.profile.backward > 0
          && Math.sign(signed) !== Math.sign(laneSigned)
          && Math.abs(signed) < mine.halfWidth + .2) return false;
        if (!route.profile.bridge
          && cityGround(doc, point).surface === 'water') return false;
        if (Math.abs(heightAt(car.path, point)
          - heightAt(car.path, lanePoint)) > 1.4) return false;
        // Exact oriented clearance with height, same SAT as the
        // movement validation; no axis-aligned approximation.
        const box = { x: point.x, z: point.z, yaw,
          halfWidth: mine.halfWidth, halfLength: mine.halfLength,
          y: heightAt(car.path, point) + mine.halfHeight,
          halfHeight: mine.halfHeight };
        for (const obstacle of obstaclesFor(car))
          if (boxPenetration(box,
            { ...obstacle, yaw: obstacle.yaw ?? yaw }, .2) > 0)
            return false;
        return true;
      };

      for (const [index, car] of cars.entries()) {
        const pose = poses[index]!;
        const dir = { dx: Math.sin(pose.yaw), dz: Math.cos(pose.yaw) };
        const mine = trafficHalfExtents(car.variant);
        const obstacles = obstaclesFor(car);
        const outgoing = next.get(car.path.lane.id) ?? [];
        const remaining = car.path.total - car.s;
        const owner = control.owns(car.id, car.path.lane.to);
        const enterAt = car.path.total - car.path.entry;
        const stops = car.turn || car.maneuver ? []
          : outgoing.length
            ? (owner ? [] : [enterAt - gateStopOffset(mine.halfLength)])
            : [car.path.total - gateStopOffset(mine.halfLength)];
        // Actual centre path ahead for swept-corridor obstacle
        // braking: lane, then the granted connector and exit lane.
        const pathAhead: Point[] = [];
        if (car.turn) {
          for (let at = car.turn.s; at < car.turn.total; at += 2)
            pathAhead.push(poseOn(car.turn.points, car.turn.at, at));
          pathAhead.push(car.turn.points.at(-1)!);
          for (let at = 3; at < Math.min(car.turn.to.total, 15); at += 3)
            pathAhead.push(poseOn(car.turn.to.lane.points,
              car.turn.to.at, at));
        } else if (!car.maneuver) {
          const end = Math.min(car.path.total, car.s + 36);
          for (let at = car.s; at < end; at += 3)
            pathAhead.push(poseOn(car.path.lane.points, car.path.at, at));
          pathAhead.push(poseOn(car.path.lane.points, car.path.at, end));
          if (owner && outgoing.length) {
            const chosen = chooseConnection(outgoing,
              car.serialNum, car.hops)!;
            const chosenPath = paths.get(chosen.id)!;
            pathAhead.push(...(turns.get(
              car.path.lane.id + '>' + chosen.id)
              ?? [car.path.lane.points.at(-1)!, chosen.points[0]!]));
            for (let at = 3; at < Math.min(chosenPath.total, 15); at += 3)
              pathAhead.push(poseOn(chosen.points, chosenPath.at, at));
          }
        }
        const decision = decideSpeed({
          pose: { ...pose, y: pose.y + mine.halfHeight }, dir, ...mine,
          pathAhead,
          cruise: cruiseSpeed(authoredCruise(car.path.lane.speed),
            car.variant, !!car.turn || remaining < 5),
          progress: car.turn ? car.turn.s : car.s, stops, obstacles,
          actualSpeed: car.speed, dt: stepSeconds,
        });
        car.honkBlocked = honkDecision({
          front: decision.front, speed: car.speed,
          stopDistance: decision.stopDistance,
          remaining: car.turn ? Infinity : remaining,
          maneuver: !!car.maneuver,
        });
        if (!car.maneuver && !car.turn) {
          const brain = maneuverBrainStep(car.brain, {
            dt: stepSeconds, speed: car.speed,
            eligible: car.variant <= 2, reserved: owner,
            displaced: false,
            nearJunction: owner
              || remaining < car.path.entry + gateStopOffset(mine.halfLength) + 12
              || car.s < car.path.exit + 12,
            stopDistance: decision.stopDistance,
            blocker: passableBlocker(decision.front), budget,
          }, {
            planBypass: (blocker, attempt) => planBypass(
              { length: car.path.total, at: (s: number) => {
                const p = poseOn(car.path.lane.points, car.path.at, s);
                return { ...p, dx: Math.sin(p.yaw), dz: Math.cos(p.yaw) };
              } },
              car.s, pose, blocker, mine.halfWidth, mine.halfLength,
              clearHook(car),
              (lo, hi) => lo > car.path.exit + mine.halfLength
                && hi < enterAt - gateStopOffset(mine.halfLength),
              obstacles, attempt),
          });
          if (brain?.kind === 'bypass') {
            car.maneuver = { path: brain.plan, cursor: { segment: 0, metres: 0 } };
            car.honkBlocked = false;
          }
        }
        if (car.maneuver) {
          // Kinematic execution of the shared maneuver: core speed
          // decision, pose taken from the validated path.
          const { path, cursor } = car.maneuver;
          const segment = path.segments[cursor.segment]!;
          const target = reactionPose(path, cursor, .75);
          const command = maneuverCommand({
            pose, yaw: pose.yaw,
            velocity: { vx: dir.dx * car.speed, vz: dir.dz * car.speed },
            dt: stepSeconds, reverse: segment.reverse,
            segmentRemaining: segment.lane.length - cursor.metres,
            target, pathPoint: reactionPose(path, cursor),
            pathYaw: target.yaw, clear: clearHook(car),
          });
          car.speed = command.speed;
          car.brain.stalled = car.speed < .15
            ? car.brain.stalled + stepSeconds : 0;
          const before = { segment: cursor.segment, metres: cursor.metres,
            s: car.s, maneuver: car.maneuver };
          cursor.metres += car.speed * stepSeconds;
          if (cursor.metres >= segment.lane.length - .25) {
            if (cursor.segment + 1 < path.segments.length) {
              cursor.segment++; cursor.metres = 0; car.brain.stalled = 0;
            } else {
              car.s = path.returnAt; car.maneuver = undefined;
              car.brain.retry = 1.5; car.brain.stalled = 0;
            }
          }
          // Physical validation of the proposed kinematic pose:
          // never create a footprint overlap, but allow escaping
          // one that already exists.
          const proposed = carPose(car);
          const proposedPenetration = penetrationAt(car, proposed);
          if (proposedPenetration > .002
              && proposedPenetration > penetrationAt(car, pose) + .002) {
            cursor.segment = before.segment; cursor.metres = before.metres;
            car.s = before.s; car.maneuver = before.maneuver;
            car.speed = 0;
          } else {
            car.odo += Math.hypot(proposed.x - pose.x,
              proposed.z - pose.z);
            currentPoses[index] = proposed;
          }
          continue;
        }
        car.speed = decision.speed;
        if (car.speed < .01 && decision.target === 0) car.speed = 0;
        const travel = car.speed * stepSeconds;
        const before = { path: car.path, s: car.s, turn: car.turn,
          hops: car.hops, speed: car.speed };
        let segmentLength = car.turn ? car.turn.total : car.path.total;
        const room = segmentLength - (car.turn ? car.turn.s : car.s);
        const advanced = advanceTravel(travel, room, () => {
          if (car.turn) {
            car.path = car.turn.to; car.s = 0; car.turn = undefined;
            segmentLength = car.path.total;
            return segmentLength;
          }
          const chosen = chooseConnection(outgoing, car.serialNum, car.hops);
          if (!chosen) {
            car.s = Math.max(0,
              car.path.total - gateStopOffset(mine.halfLength));
            return null;
          }
          if (!owner) {
            // Never roll into the footprint ungranted; hold at the
            // same stop position the speed profile targets.
            car.s = Math.max(0, enterAt - gateStopOffset(mine.halfLength));
            car.speed = 0; return null;
          }
          car.hops++;
          const to = paths.get(chosen.id)!;
          const points = turns.get(car.path.lane.id + '>' + chosen.id)
            ?? [car.path.lane.points.at(-1)!, chosen.points[0]!];
          const at = lengths(points);
          const turnTotal = at.at(-1)!;
          if (turnTotal < .01) {
            car.path = to; car.s = 0;
            segmentLength = car.path.total;
            return segmentLength;
          }
          car.turn = {
            to, node: car.path.lane.to, points, at, total: turnTotal, s: 0,
            y0: heightAt(car.path, points[0]!), y1: heightAt(to, points.at(-1)!),
          };
          car.s = car.path.total;
          segmentLength = turnTotal;
          return segmentLength;
        });
        if (!advanced.stopped) {
          const position = segmentLength - advanced.remaining;
          if (car.turn) car.turn.s = position; else car.s = position;
        }
        // Physical validation of the proposed kinematic pose
        // against real oriented footprints at the same height:
        // never create an overlap, but allow escaping one that
        // already exists (spawn/maneuver residue).
        const proposed = carPose(car);
        const proposedPenetration = penetrationAt(car, proposed);
        if (proposedPenetration > .002
            && proposedPenetration > penetrationAt(car, pose) + .002) {
          car.path = before.path; car.s = before.s; car.turn = before.turn;
          car.hops = before.hops; car.speed = 0;
        } else {
          car.odo += Math.hypot(proposed.x - pose.x,
            proposed.z - pose.z);
          currentPoses[index] = proposed;
        }
        // One-way dead end: wait, then recycle onto another legal lane
        // instead of reversing against the authored direction.
        if (!car.turn && !outgoing.length
            && car.path.total - car.s <= gateStopOffset(mine.halfLength) + .05
            && car.speed === 0) {
          car.deadWait += stepSeconds;
          if (car.deadWait > 2) {
            const p = carPose(car);
            const visible = lastPlayer && lastView
              && Math.hypot(p.x - lastPlayer.x, p.z - lastPlayer.z) <= 110
              && p.x >= lastView.min.x - 10 && p.x <= lastView.max.x + 10
              && p.z >= lastView.min.z - 10 && p.z <= lastView.max.z + 10;
            if (playMode && visible) car.deadWait = 0;
            else {
              cars.splice(index, 1);
              if (!playMode) topUp();
              break;
            }
          }
        } else car.deadWait = 0;
      }
    },
    /**
     * F149 takeover transfer: remove the car from traffic ownership
     * (junction reservation released through the shared control, as
     * the original residency does) and hand its identity/pose/variant
     * to the play adapter, which converts body/art/driver without
     * duplicating any of them. Null when the car is already gone.
     */
    takeOver(id: string): CityTrafficCar | null {
      const index = cars.findIndex(car => car.id === id);
      if (index < 0) return null;
      const [car] = cars.splice(index, 1);
      snapshotCache = null;
      control.step([], new Map(cars.map(other => [other.id, other.odo])), 0);
      const pose = carPose(car!);
      return {
        id: car!.id, laneId: car!.path.lane.id,
        x: pose.x, y: pose.y, z: pose.z, yaw: pose.yaw,
        speed: car!.speed, waiting: car!.speed < .05, yielding: false,
        variant: car!.variant, honkBlocked: false,
      };
    },
    /** Immediate stop and disposal; the saved graph is untouched. */
    dispose() {
      disposed = true;
      cars = []; snapshotCache = null;
      paths.clear(); next.clear(); turns.clear(); gates.clear(); routes.clear();
    },
  };
}
export type CityTraffic = ReturnType<typeof createCityTraffic>;

/**
 * F147 shared safe-standing validation for the authored spawn, restored
 * checkpoints and teleport landings. Document-exact (terrain triangles,
 * road/bridge decks, placement footprints with vertical span) and
 * independent of tile residency; callers still gate the chosen pose
 * against the installed Rapier colliders before moving any body.
 * A saved support height (`preferredY`) pins the level, so an underpass
 * checkpoint restores under the bridge and a deck checkpoint on it;
 * re-terraformed ground whose support moved away is rejected instead
 * of burying or dropping the capsule.
 */
export type CitySupport = { y: number; kind: 'ground' | 'road' | 'bridge' };
export type CityStandingResult =
  | { ok: true; point: Point; y: number; kind: CitySupport['kind'] }
  | { ok: false; reason: 'outside' | 'water' | 'occupied' | 'steep' | 'support-moved' | 'head-clearance' };
export type CityStandingOptions = {
  /** Support height the pose was captured on; level must still exist. */
  preferredY?: number | undefined;
  /** Spawn authoring stays on dry ground; checkpoints may use decks. */
  allowBridge?: boolean;
  radius?: number;
  height?: number;
};

export function createCityStandingValidator(doc: CityDocument, catalog: EditorCatalog,
    shared?: { support?: CitySupportIndex; solids?: CitySolidIndex }) {
  const support = shared?.support ?? createCitySupportIndex(doc);
  const solidIndex = shared?.solids
    ?? createCitySolidIndex(doc, catalog, p => playPlacementKind(catalog, p), support.groundAt);
  const half = doc.extent / 2;
  const solidsNear = (point: Point) => solidIndex.near(point).filter(solid => solid.blocks);
  const detailColliders = new Map<string, ReturnType<typeof originalDetailMesh>['collider']>();

  function supports(point: Point): CitySupport[] {
    return support.supports(point).map(hit => ({ y: hit.y, kind: hit.kind }));
  }

  const segmentDistance = (point: Point, a: Point, b: Point): number => {
    const dx = b.x - a.x, dz = b.z - a.z;
    const length = dx * dx + dz * dz;
    const t = length ? Math.max(0, Math.min(1,
      ((point.x - a.x) * dx + (point.z - a.z) * dz) / length)) : 0;
    return Math.hypot(point.x - (a.x + dx * t), point.z - (a.z + dz * t));
  };
  const footprintDistance = (point: Point, corners: Point[]): number => {
    const inside = [1, -1].some(sign => corners.every((corner, i) => {
      const following = corners[(i + 1) % 4]!;
      return sign * ((following.x - corner.x) * (point.z - corner.z)
        - (following.z - corner.z) * (point.x - corner.x)) >= 0;
    }));
    if (inside) return 0;
    return Math.min(...corners.map((corner, i) =>
      segmentDistance(point, corner, corners[(i + 1) % 4]!)));
  };

  /** Height-aware footprint occupancy for a capsule/chassis span. */
  function footprintBlocked(point: Point, radius: number,
      bottom: number, top: number, ignoreId?: string): boolean {
    for (const solid of solidsNear(point)) {
      const placement = solid.placement;
      if (placement.id === ignoreId) continue;
      if (placement.authored?.detail) {
        const [minX, maxX, minZ, maxZ] = placement.authored.detail.bounds;
        if (point.x < placement.point.x + minX - radius - .2
          || point.x > placement.point.x + maxX + radius + .2
          || point.z < placement.point.z + minZ - radius - .2
          || point.z > placement.point.z + maxZ + radius + .2) continue;
        // Detail colliders are built once per placement, not per query.
        if (!detailColliders.has(placement.id))
          detailColliders.set(placement.id, originalDetailMesh(placement).collider);
        const shape = detailColliders.get(placement.id);
        if (shape) for (let i = 0; i < shape.vertices.length; i += 9) {
          const v = shape.vertices.subarray(i, i + 9);
          if (Math.max(v[1]!, v[4]!, v[7]!) < bottom + .2
            || Math.min(v[1]!, v[4]!, v[7]!) > top) continue;
          if (project([{ x: v[0]!, z: v[2]! }, { x: v[3]!, z: v[5]! },
            { x: v[6]!, z: v[8]! }, { x: v[0]!, z: v[2]! }], point)!.d <= radius + .2)
            return true;
        }
        continue;
      }
      if (solid.top <= bottom + .22 || solid.bottom >= top) continue;
      if (placement.authored?.collisionBoxes) {
        const dx = point.x - placement.point.x, dz = point.z - placement.point.z;
        const c = Math.cos(placement.yaw), s = Math.sin(placement.yaw);
        const x = (dx * c - dz * s) / placement.scale;
        const z = (dx * s + dz * c) / placement.scale;
        if (placement.authored.collisionBoxes.some(box =>
          placement.authored!.baseY + box.max[1] * placement.scale > bottom + .22
          && placement.authored!.baseY + box.min[1] * placement.scale < top
          && x >= box.min[0] - radius - .2 && x <= box.max[0] + radius + .2
          && z >= box.min[2] - radius - .2 && z <= box.max[2] + radius + .2))
          return true;
        continue;
      }
      if (footprintDistance(point, solid.corners) < radius + .01) return true;
    }
    return false;
  }

  function validate(point: Point, options: CityStandingOptions = {}): CityStandingResult {
    const radius = options.radius ?? .35;
    const height = options.height ?? 1.8;
    if (!Number.isFinite(point.x) || !Number.isFinite(point.z)
      || Math.abs(point.x) >= half - .5 || Math.abs(point.z) >= half - .5)
      return { ok: false, reason: 'outside' };
    const candidates = supports(point)
      .filter(support => options.allowBridge !== false || support.kind !== 'bridge');
    if (!candidates.length) return { ok: false, reason: 'water' };
    const ordered = options.preferredY === undefined ? candidates
      : [...candidates].sort((a, b) =>
          Math.abs(a.y - options.preferredY!) - Math.abs(b.y - options.preferredY!));
    if (options.preferredY !== undefined
      && Math.abs(ordered[0]!.y - options.preferredY) > 1)
      return { ok: false, reason: 'support-moved' };
    let failure: CityStandingResult = { ok: false, reason: 'occupied' };
    for (const support of ordered) {
      if (options.preferredY !== undefined
        && Math.abs(support.y - options.preferredY) > 1) continue;
      // A deck overhead must clear the whole capsule (underpass).
      if (candidates.some(other => other.kind === 'bridge'
        && other.y > support.y + .22 && other.y < support.y + height + .04)) {
        failure = { ok: false, reason: 'head-clearance' };
        continue;
      }
      let steep = false;
      for (const [dx, dz] of [[.6, 0], [-.6, 0], [0, .6], [0, -.6]] as const) {
        const sample = supports({ x: point.x + dx, z: point.z + dz })
          .filter(other => options.allowBridge !== false || other.kind !== 'bridge')
          .sort((a, b) => Math.abs(a.y - support.y) - Math.abs(b.y - support.y))[0];
        if (!sample || Math.abs(sample.y - support.y) > .8) { steep = true; break; }
      }
      if (steep) { failure = { ok: false, reason: 'steep' }; continue; }
      if (footprintBlocked(point, radius, support.y, support.y + height + .04)) {
        failure = { ok: false, reason: 'occupied' };
        continue;
      }
      return { ok: true, point: { x: point.x, z: point.z }, y: support.y, kind: support.kind };
    }
    return failure;
  }
  return { supports, validate, footprintBlocked, support, solids: solidIndex };
}
export type CityStandingValidator = ReturnType<typeof createCityStandingValidator>;

/** Validated Custom Map spawn: dry, gentle, clear of placed footprints. */
export function validateCitySpawn(doc: CityDocument, catalog: EditorCatalog):
  { ok: true; point: Point; y: number } | { ok: false; error: string } {
  if (!doc.spawn) return { ok: false, error: 'Set a start point first (Terrain → Start point).' };
  // Authored spawn keeps a small tolerance (a capsule depenetrates a
  // few centimetres from a parked car); checkpoints and teleport
  // landings use the full capsule radius.
  const result = createCityStandingValidator(doc, catalog)
    .validate(doc.spawn, { allowBridge: false, radius: .2 });
  if (result.ok) return { ok: true, point: result.point, y: result.y };
  return { ok: false, error: result.reason === 'water' || result.reason === 'outside'
    ? 'The start point is in water. Move it onto dry land.'
    : result.reason === 'occupied' || result.reason === 'head-clearance'
      ? 'The start point is inside a placed object. Move it clear.'
      : 'The start point needs flatter dry ground around it.' };
}

export type PlayPlacementKind = 'drivable' | 'solid' | 'visual' | 'inert';
/**
 * Gameplay compatibility of a placed object in Custom Map play. F149:
 * every catalog vehicle with an available shared definition is drivable
 * (car/motorcycle/bicycle/boat/jet-ski/helicopter, parked, vehicle-spawn
 * and authored original-copy alike, exactly like the original world's
 * parked cars); the plane stays solid/visual until issue #205. Actor
 * markers stay inert metadata; other source-mesh families get footprint
 * collision. Authored detail/facade art has no vehicle definition and
 * keeps its authored collision.
 */
export function playPlacementKind(catalog: EditorCatalog, placement: Placement): PlayPlacementKind {
  if (placement.role === 'actor-marker') return 'inert';
  const entry = objectEntry(catalog, placement.assetId);
  if (!entry) return 'visual';
  const definition = vehicleDefinitionFor(placement.assetId);
  if (definition?.available && !placement.authored?.detail && !placement.authored?.facade)
    return 'drivable';
  const profile = entry.placementProfiles.find(p => p.role === placement.role)
    ?? entry.placementProfiles[0];
  return profile && profile.collision.kind !== 'none' ? 'solid' : 'visual';
}
