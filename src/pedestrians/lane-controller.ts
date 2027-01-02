import type { LightPhase } from '../rendering/day-night.ts';
import type { Bounds, Point } from '../world/island.ts';
import type { WorldLane } from '../world/world-source.ts';

/**
 * F148 shared pedestrian controller (D-203 hard gate, Jan's parity
 * rule): ONE neutral lane-walking implementation serves the original
 * world and custom maps; nothing is implemented twice. Spawn/despawn,
 * lane walking with junction turns/crossings over the declared `next`
 * topology, scratch-commit swept step validation, reactions (avoid,
 * flee, witness phone, knockdown, driver pull), render interpolation
 * and snapshots all live here exactly once.
 *
 * Everything world-specific arrives through adapter options/hooks:
 * the lane set (original sidewalk strips vs. WorldSource foot lanes),
 * the support-height query (curb/surface vs. terrain/bridge deck),
 * spawn ranking/direction/eligibility (daily routines, plaza visits),
 * the vehicle-threat filter (original sidewalk-encroachment surface
 * check vs. plain geometry), dwell areas (civic plaza), foot-height
 * smoothing (curb lift), hop-on-player-vehicle, spacing and the
 * snapshot description shape. `createPedestrianController` below is
 * the custom-map adapter; `createResidents` in `./index.ts` is the
 * original-world adapter over this same core.
 */

export const RESIDENT_CAP = 15;
/**
 * Shared ambient density policy: day phase, rain and zone density
 * (1..3). Zone density 2 without rain is the original-world baseline
 * (day 15, dawn/dusk 10, night 5); sparse zones and rain thin out,
 * dense zones never exceed the resident cap. Both runtimes consume
 * this; city play passes its zone/rain, the original its routine
 * phase.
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
export type ResidentPose = Point & { yaw: number; motion: ResidentMotion; seconds: number; footY?: number; eventBend?: number; fishingLift?: number; retailDrink?: boolean; shopPose?: 'sit' | 'serve' | 'order'; reaction?: ResidentReactionPose; riding?: { readonly lean: number } } & { ambientScale?: number; ambientPose?: 'keys' | 'picnic' | 'hop' };
export type ResidentStreetPose = { scold?: boolean; phoneRaise?: number };
/** Shared witness-phone presentation: raise, hold, lower over 3.6 s. */
export const phoneRaiseAt = (elapsed: number): number =>
  Math.max(0, Math.min(1, elapsed / .42, (3.6 - elapsed) / .48));
export const RESIDENT_RADIUS = .29;
export const RESIDENT_HALF_HEIGHT = .78;
export const RESIDENT_FALL_SECONDS = .42;
export const RESIDENT_DOWN_SECONDS = .33;
export const RESIDENT_GET_UP_SECONDS = .66;

export interface ResidentBody {
  readonly token?: Readonly<{ id: number }>;
  move(pose: ResidentPose): void;
  clear(point: Point): boolean;
  touchesPlayer(): boolean;
  dispose(): void;
}
export interface ResidentVehicleHazard extends Point {
  readonly player?: boolean; readonly vx: number; readonly vz: number;
  readonly halfWidth: number; readonly halfLength: number;
}
export interface ResidentThreats {
  readonly walker?: Point & { readonly dx: number; readonly dz: number; readonly sprint: boolean };
  readonly vehicles?: readonly ResidentVehicleHazard[];
}
export interface ResidentVisual {
  move(pose: ResidentPose & ResidentStreetPose): void;
  dispose(): void;
}

/** One walkable lane as an adapter declares it. `next` lists the
 * lanes continuing at this lane's end node (junction topology);
 * lanes without continuations dead-end and turn around. */
export type PedestrianLaneInput = {
  readonly id: string;
  readonly points: readonly Point[];
  readonly next?: readonly string[];
  /** Original civic-plaza visit lane (spawn eligibility hook input). */
  readonly plazaVisit?: boolean;
  /** Id reported in snapshots when it differs from the lane id. */
  readonly snapshotId?: string | number;
};
export type PedestrianUpdateContext = { readonly phase?: LightPhase };
export type PedestrianSpawnSite = {
  readonly lane: {
    readonly id: string; readonly total: number;
    readonly plazaVisit: boolean; readonly snapshotId?: string | number;
  };
  readonly s: number; readonly x: number; readonly z: number;
};
/** Read-only actor view handed to the snapshot `describe` hook. */
export type PedestrianActorView = {
  readonly id: string;
  readonly laneId: string | null;
  readonly snapshotId?: string | number;
  readonly driver: boolean;
  readonly pulling: boolean;
  readonly scolding: boolean;
  readonly phone: boolean;
  readonly fixture: boolean;
  readonly authored: boolean;
};

/**
 * A living authored actor (custom-map human actor marker): a fixed
 * person with an authored patrol polyline or stand pose who runs
 * through this same core as every lane resident — spacing/hazard
 * clearance, flee, witness phone, knockdown/get-up, body — instead
 * of a decorative second class. `points` with total length under
 * .1 m is a stand pose at `points[0]` facing `yaw`; longer paths
 * ping-pong with `pause` at both ends at `speed`. Admission is
 * residency-bounded (spawn 50 m, evict 70 m, the wildlife radii)
 * under `authoredCap`, separate from the lane density target.
 */
export type AuthoredPedestrian = {
  readonly id: string;
  readonly points: readonly Point[];
  readonly speed?: number;
  readonly pause?: number;
  readonly yaw?: number;
  /** Authored appearance; defaults to the adapter `attach`. */
  readonly attach?: (id: string) => ResidentVisual;
};

export type PedestrianCoreOptions<Describe extends object = {}> = {
  readonly lanes: readonly PedestrianLaneInput[];
  /** Support height at the actor's level, null where nobody may stand
   * (water, carriageway for non-drivers, ...). `driver` marks an
   * ejected driver, who may stand on asphalt in the original world. */
  readonly supportY: (point: Point, actorY?: number,
    context?: { readonly driver: boolean }) => number | null;
  readonly attach: (id: string) => ResidentVisual;
  readonly body?: (position: Point) => ResidentBody | null;
  readonly random?: () => number;
  readonly idPrefix?: string;
  /** Lanes shorter than this never spawn/walk (custom maps: 6). */
  readonly minLaneLength?: number;
  readonly spawnCellSize?: number;
  readonly spawnSiteStep?: number;
  readonly spawnSiteInset?: number;
  /** At most one actor per lane (original sidewalk strips). */
  readonly uniqueLaneSpawn?: boolean;
  /** Keep trying ranked spawn sites until one spawns (original). */
  readonly tryAllSpawnCandidates?: boolean;
  /** Excess over the density target leaves off-screen (custom maps);
   * the original keeps visible residents across phase changes. */
  readonly cullExcess?: boolean;
  readonly siteEligible?: (site: PedestrianSpawnSite,
    context: PedestrianUpdateContext) => boolean;
  readonly siteRank?: (site: PedestrianSpawnSite, player: Point,
    context: PedestrianUpdateContext) => number;
  readonly spawnDirection?: (site: PedestrianSpawnSite, player: Point,
    context: PedestrianUpdateContext) => 1 | -1;
  /** Whether a moving vehicle threatens an actor at `point`. Default:
   * plain approach geometry. The original injects its sidewalk
   * surface-encroachment check (`approachingVehicle`). */
  readonly threatFilter?: (point: Point, vehicle: ResidentVehicleHazard) => boolean;
  /** Brief hop when fleeing the player's vehicle (original). */
  readonly hopOnPlayerVehicle?: boolean;
  /** Actor spacing kept while lane-walking / moving freely. */
  readonly walkSpacing?: number;
  readonly freeSpacing?: number;
  /** Free movement (flee/return) also avoids hazards (custom maps);
   * the original flees across hazard footprints. */
  readonly freeMoveHazards?: boolean;
  /** Dwell area: actors inside periodically pause (civic plaza at
   * dusk) and never jog there. Timings are the shared original ones. */
  readonly dwell?: {
    readonly area: (point: Point, context: PedestrianUpdateContext) => boolean;
  };
  /** Smooth the visual/body foot height after each step (curb lift);
   * returns the carried lift state and the foot height to publish. */
  readonly smoothFootY?: (lift: number | undefined, position: Point,
    dt: number) => { readonly lift: number; readonly footY: number };
  /** Witness eye height for a given foot height. */
  readonly witnessY?: (footY: number) => number;
  /** Ejected-driver reserve (original: 2, custom maps: 0). */
  readonly driverReserve?: number;
  /** Foot height a driver pull starts from (original pavement datum). */
  readonly driverPullBaseY?: number;
  /** Inspection fixture: spawn exactly one stationary actor here. */
  readonly fixture?: { readonly laneId: string; readonly s: number };
  /** Living authored actors (human markers) in this same core. */
  readonly authored?: readonly AuthoredPedestrian[];
  /** Active authored ceiling; overflow stays unadmitted (the caller
   * renders it as cheap static art) and promotes as slots free. */
  readonly authoredCap?: number;
  /** Authored admissions per simulated second (token bucket, burst
   * 2): bounded per frame/time, never per update call. */
  readonly authoredAdmissionPerSecond?: number;
  /** Cheap static art for authored overflow beyond the cap: same
   * residency/budget, promoted to a living actor as slots free,
   * never a second registry. Absent = overflow simply unadmitted. */
  readonly authoredStaticAttach?: (id: string) => ResidentVisual;
  /** Extra snapshot fields per actor (adapter snapshot shape). */
  readonly describe?: (view: PedestrianActorView) => Describe;
};

type Lane = {
  id: string; points: readonly Point[]; at: number[]; total: number;
  next: readonly string[]; plazaVisit: boolean;
  snapshotId?: string | number;
};
type Actor = {
  id: string; lane: Lane | null; s: number; direction: 1 | -1;
  position: ResidentPose; previous: ResidentPose; phase: number;
  canJog: boolean; visual: ResidentVisual; body?: ResidentBody;
  turn?: { to: Lane; from: Point; s: number; total: number } | undefined;
  pauseUntil: number; fixture: boolean; returning: boolean;
  recovering?: { since: number; away: Point };
  fleeing?: { until: number; away: Point; run: boolean };
  cooldown: number; phoneSince?: number; scoldSince?: number;
  hopSince?: number; dwellUntil?: number; nextDwell?: number;
  pull?: { from: Point & { footY: number }; since: number; baseY?: number };
  footLift?: number;
  authored?: { speed: number; pause: number; home: Point; yaw: number };
};

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
const inside = (p: Point, b: Bounds, margin: number) =>
  p.x >= b.min.x - margin && p.x <= b.max.x + margin
  && p.z >= b.min.z - margin && p.z <= b.max.z + margin;
const normalized = (dx: number, dz: number): Point => {
  const n = Math.hypot(dx, dz);
  return n > .001 ? { x: dx / n, z: dz / n } : { x: 0, z: 1 };
};

/** Pose at arc length `s` along a lane polyline; the one sampling
 * implementation both adapters (and `sampleResident`) share. */
export function samplePedestrianLane(points: readonly Point[],
    at: readonly number[], total: number, s: number,
    direction: number): Point & { yaw: number } {
  const clamped = Math.max(0, Math.min(total, s));
  let lo = 1, hi = at.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (at[mid]! < clamped) lo = mid + 1; else hi = mid;
  }
  const a = points[lo - 1]!, b = points[lo]!;
  const span = Math.max(1e-6, at[lo]! - at[lo - 1]!);
  const t = Math.max(0, Math.min(1, (clamped - at[lo - 1]!) / span));
  return {
    x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t,
    yaw: Math.atan2(direction * (b.x - a.x), direction * (b.z - a.z)),
  };
}
const poseOn = (lane: Lane, s: number, direction: 1 | -1) =>
  samplePedestrianLane(lane.points, lane.at, lane.total, s, direction);

/** Plain approach geometry: the custom-map vehicle threat filter and
 * the geometric half of the original's surface-checked filter. */
export function vehicleApproaches(point: Point,
    car: ResidentVehicleHazard): boolean {
  const speed = Math.hypot(car.vx, car.vz);
  if (speed < 1.5) return false;
  const dx = car.vx / speed, dz = car.vz / speed;
  const x = point.x - car.x, z = point.z - car.z;
  const forward = x * dx + z * dz;
  return forward >= .15
    && forward <= car.halfLength + Math.min(7, speed * 1.05)
    && Math.abs(x * dz - z * dx) <= car.halfWidth + .55;
}

export function createPedestrianCore<Describe extends object = {}>(
  options: PedestrianCoreOptions<Describe>,
) {
  const random = options.random ?? Math.random;
  const idPrefix = options.idPrefix ?? 'pedestrian:';
  const walkSpacing = options.walkSpacing ?? 1.0;
  const freeSpacing = options.freeSpacing ?? 1.0;
  const driverReserve = options.driverReserve ?? 0;
  const driverPullBaseY = options.driverPullBaseY ?? 0;
  const threatFilter = options.threatFilter ?? vehicleApproaches;
  const lanes = new Map<string, Lane>();
  for (const lane of options.lanes) {
    if (lane.points.length < 2) continue;
    const at = [0];
    for (let i = 1; i < lane.points.length; i++)
      at.push(at[i - 1]! + distance(lane.points[i]!, lane.points[i - 1]!));
    if (at.at(-1)! < (options.minLaneLength ?? 6)) continue;
    lanes.set(lane.id, {
      id: lane.id, points: lane.points, at, total: at.at(-1)!,
      next: lane.next ?? [], plazaVisit: lane.plazaVisit ?? false,
      ...(lane.snapshotId !== undefined ? { snapshotId: lane.snapshotId } : {}),
    });
  }
  // Spatial spawn-candidate index: spawn windows scan only cells
  // near the player, never every lane in the world.
  const cellSize = options.spawnCellSize ?? 32;
  const spawnIndex = new Map<string, { lane: Lane; s: number; x: number; z: number }[]>();
  for (const lane of lanes.values()) {
    const inset = options.spawnSiteInset ?? 3;
    for (let s = inset; s < lane.total - inset; s += options.spawnSiteStep ?? 7) {
      const pose = poseOn(lane, s, 1);
      const key = Math.floor(pose.x / cellSize) + ':' + Math.floor(pose.z / cellSize);
      const list = spawnIndex.get(key) ?? [];
      list.push({ lane, s, x: pose.x, z: pose.z });
      spawnIndex.set(key, list);
    }
  }
  // Authored actors: patrol polylines become lanes in the same map
  // (no junction continuations, ping-pong at the ends); a degenerate
  // path is a stand pose. Homes indexed like wildlife sites so
  // admission scans only nearby cells, however many markers exist.
  type AuthoredDef = { def: AuthoredPedestrian; lane: Lane | null;
    home: Point; yaw: number };
  const authoredDefs: AuthoredDef[] = [];
  const authoredIndex = new Map<string, AuthoredDef[]>();
  for (const def of options.authored ?? []) {
    if (!def.points.length) continue;
    const at = [0];
    for (let i = 1; i < def.points.length; i++)
      at.push(at[i - 1]! + distance(def.points[i]!, def.points[i - 1]!));
    const total = at.at(-1)!;
    const home = def.points[0]!;
    const yaw = def.yaw ?? (def.points[1]
      ? Math.atan2(def.points[1].x - home.x, def.points[1].z - home.z) : 0);
    let lane: Lane | null = null;
    if (total >= .1) {
      lane = { id: 'authored:' + def.id, points: def.points, at, total,
        next: [], plazaVisit: false };
      lanes.set(lane.id, lane);
    }
    const entry = { def, lane, home, yaw };
    authoredDefs.push(entry);
    const key = Math.floor(home.x / 64) + ':' + Math.floor(home.z / 64);
    const list = authoredIndex.get(key) ?? [];
    list.push(entry); authoredIndex.set(key, list);
  }
  const authoredCap = options.authoredCap ?? authoredDefs.length;
  const authoredRate = options.authoredAdmissionPerSecond ?? Infinity;
  let authoredTokens = authoredRate === Infinity ? Infinity : 2;
  const authoredStatics = new Map<string,
    { visual: ResidentVisual; home: Point }>();
  const actors = new Map<string, Actor>();
  let serial = 0, removed = 0, seconds = 0, nextSpawn = 0;
  let nextScold = 0, nextCrashWitness = 0, fixtureSpawned = false;
  let updateContext: PedestrianUpdateContext = {};

  function release(actor: Actor) {
    actors.delete(actor.id);
    try { actor.body?.dispose(); } finally { actor.visual.dispose(); }
    removed++;
  }
  function blocked(p: Point, hazards: readonly (Point & { radius: number })[],
      ignore?: Actor) {
    return hazards.some(h => distance(p, h) < h.radius + .48)
      || [...actors.values()].some(a => a !== ignore
        && distance(p, a.position) < walkSpacing);
  }
  function spawn(lane: Lane | null, s: number, direction: 1 | -1,
      pose: { x: number; z: number; yaw: number; seconds: number },
      fixture = false, authored?: AuthoredDef): Actor | null {
    const driver = lane === null && !authored;
    const y = options.supportY(pose, undefined, { driver });
    // Lane/authored actors need support; the fixture and an ejected
    // driver spawn where the adapter placed them regardless.
    if (y === null && (lane || authored) && !fixture) return null;
    const body = options.body?.(pose);
    if (options.body && !body) return null;
    const id = authored ? authored.def.id : idPrefix + (serial + 1);
    try {
      const visual = authored?.def.attach?.(id) ?? options.attach(id);
      const position: ResidentPose = {
        ...pose, motion: 'idle', footY: y ?? driverPullBaseY,
      };
      const actor: Actor = {
        id, lane, s, direction, position, previous: position,
        phase: pose.seconds, canJog: !authored && (serial + 1) % 3 === 0,
        visual,
        pauseUntil: 0, cooldown: 0, fixture, returning: false,
        ...(body ? { body } : {}),
        ...(authored ? { authored: {
          speed: authored.def.speed ?? 1.28,
          pause: authored.def.pause ?? .8,
          home: authored.home, yaw: authored.yaw,
        } } : {}),
      };
      try { visual.move(position); } catch (error) { visual.dispose(); throw error; }
      serial++;
      actors.set(id, actor);
      return actor;
    } catch (error) { body?.dispose(); throw error; }
  }
  const gaitOffset = () => ((serial + 1) * 3.71) % 19;
  function reaction(actor: Actor, away: Point) {
    delete actor.phoneSince; delete actor.scoldSince; delete actor.hopSince;
    actor.recovering = { since: seconds, away };
    delete actor.fleeing;
    actor.position = {
      ...actor.position, yaw: Math.atan2(-away.x, -away.z), motion: 'idle',
      reaction: { stage: 'fall', progress: 0 },
    };
  }
  function flee(actor: Actor, away: Point, run: boolean) {
    delete actor.phoneSince;
    actor.fleeing = { away, run, until: seconds + (run ? 2.6 : 1.4) };
    actor.returning = true;
    actor.cooldown = seconds + (run ? 3 : 1.8);
  }
  function sweptClear(actor: Actor, next: Point,
      hazards: readonly (Point & { radius: number })[],
      ready: (p: Point) => boolean, spacing: number): number | null {
    // Sample the whole step, not only its end: no hidden progress and
    // no jumping a blocker, unloaded seam or water edge in one step.
    const span = distance(actor.position, next);
    const samples = Math.max(1, Math.ceil(span / .22));
    let y: number | null = null;
    for (let i = 1; i <= samples; i++) {
      const at = {
        x: actor.position.x + (next.x - actor.position.x) * i / samples,
        z: actor.position.z + (next.z - actor.position.z) * i / samples,
      };
      y = options.supportY(at, actor.position.footY, { driver: !actor.lane && !actor.authored });
      if (y === null || !ready(at)) return null;
      if (Math.abs(y - (actor.position.footY ?? y)) > .65) return null;
      if (hazards.some(hazard => distance(at, hazard) < hazard.radius + .48))
        return null;
      if ([...actors.values()].some(other => other !== actor
        && distance(at, other.position) < spacing)) return null;
    }
    return y;
  }
  function moveFree(actor: Actor, target: Point, ready: (p: Point) => boolean,
      speed: number, dt: number,
      hazards: readonly (Point & { radius: number })[]): boolean {
    const step = Math.min(speed * dt, distance(actor.position, target));
    const direction = normalized(target.x - actor.position.x,
      target.z - actor.position.z);
    const next = {
      x: actor.position.x + step * direction.x,
      z: actor.position.z + step * direction.z,
    };
    const y = step < .001 ? null : sweptClear(actor, next,
      options.freeMoveHazards === false ? [] : hazards, ready, freeSpacing);
    if (y === null || actor.body?.clear(next) === false) return false;
    actor.position = {
      ...next, yaw: Math.atan2(direction.x, direction.z),
      motion: speed > 2 ? 'run' : 'walk', seconds: seconds + actor.phase,
      footY: y,
    };
    return true;
  }
  function chooseNext(lane: Lane, actor: Actor): Lane | null {
    const candidates = lane.next
      .map(id => lanes.get(id)).filter((entry): entry is Lane => !!entry);
    if (!candidates.length) return null;
    // Prefer continuing roughly straight; crossings and turns stay
    // possible, U-turns onto the opposite sidewalk included.
    const heading = {
      x: Math.sin(actor.position.yaw), z: Math.cos(actor.position.yaw),
    };
    const scored = candidates.map(candidate => {
      const pose = poseOn(candidate, Math.min(4, candidate.total), 1);
      const start = candidate.points[0]!;
      const dir = normalized(pose.x - start.x, pose.z - start.z);
      return { lane: candidate, score: dir.x * heading.x + dir.z * heading.z + random() * .9 };
    }).sort((a, b) => b.score - a.score);
    return scored[0]!.lane;
  }
  function advance(actor: Actor, dt: number,
      hazards: readonly (Point & { radius: number })[],
      ready: (p: Point) => boolean, threats: ResidentThreats) {
    const idle = () => {
      const { reaction: _reaction, ...pose } = actor.position;
      actor.position = { ...pose, motion: 'idle', seconds: seconds + actor.phase };
    };
    if (actor.recovering) {
      const elapsed = Math.max(0, seconds - actor.recovering.since);
      const key = (stage: 'fall' | 'get-up', progress: number) => {
        actor.position = {
          ...actor.position, motion: 'idle', seconds: seconds + actor.phase,
          reaction: { stage, progress },
        };
      };
      if (elapsed < RESIDENT_FALL_SECONDS + RESIDENT_DOWN_SECONDS) {
        key('fall', Math.min(1, elapsed / RESIDENT_FALL_SECONDS)); return;
      }
      const up = (elapsed - RESIDENT_FALL_SECONDS - RESIDENT_DOWN_SECONDS)
        / RESIDENT_GET_UP_SECONDS;
      const { away } = actor.recovering;
      if (up < .85) { key('get-up', up); return; }
      // A walker can stop exactly where the tall capsules touched.
      // Leave a little room on supported ground before standing
      // rather than getting stuck on that contact.
      if (actor.body?.clear(actor.position) === false) {
        const clear = [.12, .24, .36]
          .map(offset => ({
            x: actor.position.x + away.x * offset,
            z: actor.position.z + away.z * offset,
          }))
          .find(point => options.supportY(point, actor.position.footY,
              { driver: !actor.lane && !actor.authored }) !== null
            && ready(point) && actor.body!.clear(point));
        if (!clear) { key('get-up', .85); return; }
        actor.position = { ...actor.position, ...clear };
      }
      if (up < 1) { key('get-up', up); return; }
      delete actor.recovering;
      idle();
      flee(actor, away, true);
    }
    if (!actor.fleeing && seconds >= actor.cooldown) {
      const { walker } = threats;
      if (walker && actor.body?.touchesPlayer()
        && (actor.position.x - walker.x) * walker.dx
          + (actor.position.z - walker.z) * walker.dz > .015) {
        const away = normalized(actor.position.x - walker.x,
          actor.position.z - walker.z);
        if (walker.sprint) { reaction(actor, away); return; }
        flee(actor, away, false);
      } else {
        const car = threats.vehicles?.find(vehicle =>
          threatFilter(actor.position, vehicle));
        if (car) {
          const cross = (actor.position.x - car.x) * car.vz
            - (actor.position.z - car.z) * car.vx;
          const sign = cross >= 0 ? 1 : -1;
          flee(actor, normalized(sign * car.vz, -sign * car.vx), true);
          if (car.player) {
            if (options.hopOnPlayerVehicle) actor.hopSince = seconds;
            if (seconds >= nextScold) {
              nextScold = seconds + 3;
              actor.scoldSince = seconds;
            }
          }
        }
      }
    }
    if (actor.phoneSince !== undefined) {
      if (seconds - actor.phoneSince < 3.6 && !actor.fleeing) { idle(); return; }
      delete actor.phoneSince;
    }
    if (actor.fleeing && seconds < actor.fleeing.until) {
      const { away, run } = actor.fleeing;
      const moved = [0, .7, -.7, 1.35, -1.35].some(angle => {
        const x = away.x * Math.cos(angle) - away.z * Math.sin(angle);
        const z = away.z * Math.cos(angle) + away.x * Math.sin(angle);
        return moveFree(actor, { x: actor.position.x + x, z: actor.position.z + z },
          ready, run ? 3.5 : 1.55, dt, hazards);
      });
      if (!moved) idle();
      return;
    }
    delete actor.fleeing;
    if (actor.fixture) { idle(); return; }
    // Return to the lane/stand pose after fleeing off it. Walk all
    // the way home: resuming lane walking from an offset would snap
    // the actor onto the lane pose in one step.
    if (actor.returning) {
      const home = actor.turn
        ? actor.turn.from
        : actor.lane
          ? poseOn(actor.lane, actor.s, actor.direction)
          : actor.authored!.home;
      if (distance(home, actor.position) > .01) {
        if (!moveFree(actor, home, ready, 1.25, dt, hazards)) idle();
        return;
      }
      actor.returning = false;
      if (actor.turn) actor.turn.s = 0;
      if (!actor.lane && actor.authored)
        actor.position = { ...actor.position, yaw: actor.authored.yaw };
    }
    if (!actor.lane) { idle(); return; }
    const inDwell = !actor.authored
      && (options.dwell?.area(actor.position, updateContext) ?? false);
    if (inDwell) {
      actor.nextDwell ??= seconds + 2.8 + actor.phase % 3;
      if (actor.dwellUntil !== undefined && seconds < actor.dwellUntil
        && !blocked(actor.position, hazards, actor)) { idle(); return; }
      if (seconds >= actor.nextDwell && !blocked(actor.position, hazards, actor)) {
        actor.dwellUntil = seconds + 2.4 + actor.phase % 2;
        actor.nextDwell = seconds + 19 + actor.phase % 7;
        idle();
        return;
      }
    } else {
      delete actor.dwellUntil;
      delete actor.nextDwell;
    }
    if (seconds < actor.pauseUntil) { idle(); return; }
    const jog = !inDwell && actor.canJog
      && (seconds + actor.phase) % 19 >= 14 && (seconds + actor.phase) % 19 < 17;
    const speed = actor.authored ? actor.authored.speed : jog ? 2.45 : 1.28;
    // Proposed lane/turn/s/pose live in scratch until the swept step
    // validates; blocked actors wait with zero hidden progress, so a
    // later clear sample can never teleport them across a blocker.
    const scratch = {
      lane: actor.lane, s: actor.s, direction: actor.direction,
      turn: actor.turn ? { ...actor.turn } : undefined,
      pauseUntil: actor.pauseUntil,
    };
    let travel = speed * dt;
    for (let guard = 0; guard < 4 && travel > 0; guard++) {
      if (scratch.turn) {
        const left = scratch.turn.total - scratch.turn.s;
        if (travel < left) { scratch.turn.s += travel; travel = 0; break; }
        travel -= left;
        scratch.lane = scratch.turn.to;
        scratch.s = 0;
        scratch.direction = 1;
        scratch.turn = undefined;
        continue;
      }
      const remaining = scratch.direction === 1
        ? scratch.lane.total - scratch.s : scratch.s;
      if (travel < remaining) {
        scratch.s += scratch.direction * travel;
        travel = 0;
        break;
      }
      travel -= remaining;
      scratch.s = scratch.direction === 1 ? scratch.lane.total : 0;
      const next = scratch.direction === 1
        ? chooseNext(scratch.lane, actor) : null;
      if (!next) {
        // Dead end: pause, turn around, walk back. Never invent a turn.
        scratch.direction = scratch.direction === 1 ? -1 : 1;
        scratch.pauseUntil = seconds + (actor.authored?.pause ?? .8);
        break;
      }
      const from = poseOn(scratch.lane, scratch.s, 1);
      const to = next.points[0]!;
      const total = distance(from, to);
      if (total < .05) {
        scratch.lane = next; scratch.s = 0; scratch.direction = 1;
        continue;
      }
      // Junction connector: the declared next-lane link, swept-checked
      // below like every other step (support, readiness, hazards).
      scratch.turn = { to: next, from: { x: from.x, z: from.z }, s: 0, total };
    }
    let pose: Point & { yaw: number };
    if (scratch.turn) {
      const to = scratch.turn.to.points[0]!;
      const t = Math.min(1, scratch.turn.s / scratch.turn.total);
      pose = {
        x: scratch.turn.from.x + (to.x - scratch.turn.from.x) * t,
        z: scratch.turn.from.z + (to.z - scratch.turn.from.z) * t,
        yaw: Math.atan2(to.x - scratch.turn.from.x, to.z - scratch.turn.from.z),
      };
    } else pose = poseOn(scratch.lane, scratch.s, scratch.direction);
    // A lane-end pause/turn-around proposes no movement; commit it.
    const still = distance(pose, actor.position) < .001;
    const y = still
      ? actor.position.footY
        ?? options.supportY(pose, actor.position.footY, { driver: false })
      : sweptClear(actor, pose, hazards, ready, walkSpacing);
    if (y === null || y === undefined
      || (!still && actor.body?.clear(pose) === false)) {
      idle();
      return;
    }
    actor.lane = scratch.lane; actor.s = scratch.s;
    actor.direction = scratch.direction; actor.turn = scratch.turn;
    actor.pauseUntil = scratch.pauseUntil;
    actor.position = {
      ...pose, motion: still ? 'idle' : jog ? 'run' : 'walk',
      seconds: seconds + actor.phase, footY: y,
    };
  }

  return {
    /**
     * Spawn/despawn around the player. `target` is the density-policy
     * count for the current phase/rain/zone; excess actors only leave
     * off-screen where the adapter culls, never in view.
     */
    update(player: Point, view: Bounds, target: number,
        hazards: readonly (Point & { radius: number })[],
        ready: (p: Point) => boolean,
        context: PedestrianUpdateContext = {}) {
      updateContext = context;
      for (const actor of actors.values()) {
        if (actor.authored) {
          // Wildlife residency radii: authored people appear within
          // 50 m of home and leave beyond 70 m out of view.
          if ([actor.authored.home, actor.position, actor.previous].every(p =>
            distance(player, p) > 70 && !inside(p, view, 10))) release(actor);
          continue;
        }
        if ([actor.position, actor.previous].every(p =>
          distance(player, p) > 87 && !inside(p, view, 10))) release(actor);
      }
      for (const [id, entry] of authoredStatics)
        if (distance(player, entry.home) > 70
          && !inside(entry.home, view, 10)) {
          entry.visual.dispose(); authoredStatics.delete(id);
        }
      // Admit authored actors nearest-first under cap + time budget;
      // overflow becomes cheap static art in this same registry and
      // promotes when a living slot frees.
      if (authoredDefs.length && !options.fixture && authoredTokens >= 1) {
        let live = [...actors.values()].filter(a => a.authored).length;
        const reach = Math.ceil(50 / 64);
        const cx = Math.floor(player.x / 64), cz = Math.floor(player.z / 64);
        const nearby: AuthoredDef[] = [];
        for (let ix = cx - reach; ix <= cx + reach; ix++)
          for (let iz = cz - reach; iz <= cz + reach; iz++)
            nearby.push(...(authoredIndex.get(ix + ':' + iz) ?? []));
        nearby.sort((a, b) =>
          distance(player, a.home) - distance(player, b.home));
        for (const entry of nearby) {
          if (authoredTokens < 1) break;
          if (actors.has(entry.def.id)) continue;
          if (distance(player, entry.home) >= 50 || !ready(entry.home))
            continue;
          if (live < authoredCap) {
            if ([...actors.values()].some(a =>
              distance(a.position, entry.home) < .6)) continue;
            authoredTokens -= 1;
            const statik = authoredStatics.get(entry.def.id);
            if (spawn(entry.lane, 0, 1,
              { ...entry.home, yaw: entry.yaw, seconds }, false, entry)) {
              live++;
              if (statik) {
                statik.visual.dispose();
                authoredStatics.delete(entry.def.id);
              }
            }
          } else if (options.authoredStaticAttach
            && !authoredStatics.has(entry.def.id)) {
            const footY = options.supportY(entry.home, undefined,
              { driver: false });
            if (footY === null) continue;
            authoredTokens -= 1;
            const visual = options.authoredStaticAttach(entry.def.id);
            visual.move({ ...entry.home, yaw: entry.yaw, motion: 'idle',
              seconds, footY });
            authoredStatics.set(entry.def.id,
              { visual, home: entry.home });
          }
        }
      }
      if (options.fixture) {
        const lane = lanes.get(options.fixture.laneId);
        if (lane && !fixtureSpawned) {
          const pose = poseOn(lane, options.fixture.s, 1);
          if (ready(pose))
            fixtureSpawned = Boolean(spawn(lane, options.fixture.s, 1,
              { ...pose, seconds: 0 }, true));
        }
        return;
      }
      if (options.cullExcess) {
        let laneCount = [...actors.values()]
          .filter(a => a.lane && !a.authored).length;
        for (const actor of actors.values()) {
          if (laneCount <= target) break;
          if (actor.authored || !actor.lane) continue;
          if (distance(player, actor.position) > 40
            && !inside(actor.position, view, 2)) { release(actor); laneCount--; }
        }
      }
      const laneActors = [...actors.values()]
        .filter(a => a.lane && !a.authored).length;
      if (laneActors >= Math.min(RESIDENT_CAP, target)
        || seconds < nextSpawn) return;
      nextSpawn = seconds + .32;
      const eligible: { site: PedestrianSpawnSite; lane: Lane; rank: number }[] = [];
      const reach = Math.ceil(65 / cellSize);
      const cx = Math.floor(player.x / cellSize);
      const cz = Math.floor(player.z / cellSize);
      for (let ix = cx - reach; ix <= cx + reach; ix++)
        for (let iz = cz - reach; iz <= cz + reach; iz++)
          for (const candidate of spawnIndex.get(ix + ':' + iz) ?? []) {
            const { lane, s } = candidate;
            const site: PedestrianSpawnSite = {
              lane: {
                id: lane.id, total: lane.total, plazaVisit: lane.plazaVisit,
                ...(lane.snapshotId !== undefined
                  ? { snapshotId: lane.snapshotId } : {}),
              },
              s, x: candidate.x, z: candidate.z,
            };
            if (options.siteEligible && !options.siteEligible(site, context))
              continue;
            const d = distance(player, candidate);
            if (d > 65 || d < 13 || inside(candidate, view, 2)
              || !ready(candidate) || blocked(candidate, hazards)) continue;
            if ([...actors.values()].some(a =>
              distance(a.position, candidate) < 8
              || (options.uniqueLaneSpawn && a.lane?.id === lane.id))) continue;
            if (options.supportY(candidate, undefined, { driver: false }) === null)
              continue;
            eligible.push({
              site, lane,
              rank: options.siteRank
                ? options.siteRank(site, player, context)
                : d + random() * 18,
            });
          }
      eligible.sort((a, b) => a.rank - b.rank);
      for (const { site, lane } of eligible) {
        const direction = options.spawnDirection
          ? options.spawnDirection(site, player, context) : 1;
        const pose = poseOn(lane, site.s, direction);
        if (spawn(lane, site.s, direction,
          { ...pose, seconds: gaitOffset() })) break;
        if (!options.tryAllSpawnCandidates) break;
      }
    },
    step(dt: number, hazards: readonly (Point & { radius: number })[],
        ready: (point: Point) => boolean, threats: ResidentThreats = {}) {
      seconds += dt;
      if (authoredRate !== Infinity)
        authoredTokens = Math.min(2, authoredTokens + dt * authoredRate);
      for (const actor of actors.values()) {
        actor.previous = actor.position;
        advance(actor, dt, hazards, ready, threats);
        if (options.smoothFootY) {
          // Step onto/off raised sidewalks: visual footY and the body
          // floor (the adapter reads footY) share this smoothed lift.
          const smoothed = options.smoothFootY(actor.footLift,
            actor.position, dt);
          actor.footLift = smoothed.lift;
          actor.position = { ...actor.position, footY: smoothed.footY };
        }
        actor.body?.move(actor.position);
      }
    },
    roadKnockdown(bodies: readonly Readonly<{ id: number }>[], source: Point) {
      let struck = false;
      for (const actor of actors.values()) {
        if (actor.recovering || !actor.body?.token
          || !bodies.includes(actor.body.token)) continue;
        reaction(actor, normalized(actor.position.x - source.x,
          actor.position.z - source.z));
        actor.previous = actor.position;
        struck = true;
      }
      return struck;
    },
    reportCrash(source: Point, struck: readonly Readonly<{ id: number }>[] = []) {
      if (seconds < nextCrashWitness) return false;
      let nearest: Actor | undefined, nearestDistance = 12;
      for (const actor of actors.values()) {
        if ((!actor.lane && !actor.authored) || actor.recovering || actor.fleeing
          || actor.phoneSince !== undefined
          || (actor.body?.token && struck.includes(actor.body.token))) continue;
        const d = distance(actor.position, source);
        if (d > nearestDistance) continue;
        nearestDistance = d; nearest = actor;
      }
      if (!nearest) return false;
      nextCrashWitness = seconds + 9;
      nearest.phoneSince = seconds;
      nearest.position = {
        ...nearest.position,
        yaw: Math.atan2(source.x - nearest.position.x,
          source.z - nearest.position.z),
        motion: 'idle',
      };
      return true;
    },
    witnesses() {
      return [...actors.values()].flatMap(actor =>
        (actor.lane || actor.authored) && !actor.recovering && actor.body?.token
          ? [{
              point: {
                x: actor.position.x,
                y: options.witnessY
                  ? options.witnessY(actor.position.footY ?? 0)
                  : (actor.position.footY ?? 0) + 1.32,
                z: actor.position.z,
              },
              body: actor.body.token,
            }]
          : []);
    },
    canEjectDriver() {
      return [...actors.values()].filter(a => !a.lane && !a.authored).length < driverReserve;
    },
    prepareDriver(point: Point, awayFrom: Point,
        seat: Point & { footY: number }, baseY?: number) {
      if ([...actors.values()].filter(a => !a.lane && !a.authored).length >= driverReserve)
        return null;
      const actor = spawn(null, 0, 1, { ...point, yaw: 0, seconds });
      if (!actor) return null;
      return {
        start() {
          reaction(actor, normalized(point.x - awayFrom.x,
            point.z - awayFrom.z));
          actor.recovering!.since += DRIVER_PULL_SECONDS * .75;
          actor.pull = { from: seat, since: seconds, ...(baseY === undefined ? {} : { baseY }) };
          actor.previous = actor.position;
          actor.body?.move(actor.position);
        },
        dispose() { release(actor); },
      };
    },
    render(alpha: number) {
      for (const actor of actors.values()) {
        const p = actor.previous, q = actor.position;
        const reactionPose = p.reaction?.stage === q.reaction?.stage
          && p.reaction && q.reaction
          ? {
              ...q.reaction,
              progress: p.reaction.progress
                + (q.reaction.progress - p.reaction.progress) * alpha,
            }
          : q.reaction;
        let x = p.x + (q.x - p.x) * alpha, z = p.z + (q.z - p.z) * alpha;
        let footY: number | undefined;
        if (actor.pull) {
          const elapsed = seconds - actor.pull.since
            - (q.seconds - p.seconds) * (1 - alpha);
          const t = Math.max(0, Math.min(1, elapsed / DRIVER_PULL_SECONDS));
          if (t === 1) delete actor.pull;
          else {
            const eased = t * t * (3 - 2 * t);
            x = actor.pull.from.x + (x - actor.pull.from.x) * eased;
            z = actor.pull.from.z + (z - actor.pull.from.z) * eased;
            const baseY = actor.pull.baseY ?? driverPullBaseY;
            footY = baseY + (actor.pull.from.footY - baseY) * (1 - eased);
          }
        }
        const hop = (seconds - (actor.hopSince ?? -1)) / .4;
        if (hop >= 0 && hop < 1 && distance(p, q) > .001
          && footY === undefined)
          footY = (q.footY ?? driverPullBaseY) + Math.sin(Math.PI * hop) * .31;
        const stepFootY = footY ?? ((p.footY ?? q.footY ?? 0)
          + ((q.footY ?? 0) - (p.footY ?? q.footY ?? 0)) * alpha);
        actor.visual.move({
          ...q, x, z,
          scold: actor.scoldSince !== undefined
            && seconds - actor.scoldSince < 1.7,
          ...(actor.phoneSince !== undefined
            ? { phoneRaise: phoneRaiseAt(seconds - actor.phoneSince) } : {}),
          seconds: p.seconds + (q.seconds - p.seconds) * alpha,
          footY: stepFootY,
          ...(reactionPose ? { reaction: reactionPose } : {}),
        });
      }
    },
    collisionActors: () => [...actors.values()].map(actor => ({
      point: actor.position, release: () => release(actor),
    })),
    /** Narrow, synchronous ground-track feed; no diagnostic snapshot. */
    appendTrackSources(out: {
      id: string; x: number; z: number; yaw: number; motion: ResidentMotion;
    }[]) {
      for (const actor of actors.values()) out.push({
        id: `npc:${actor.id}`, x: actor.position.x, z: actor.position.z,
        yaw: actor.position.yaw, motion: actor.position.motion,
      });
    },
    authoredCount: () =>
      [...actors.values()].filter(a => a.authored).length,
    snapshot() {
      return {
        cap: RESIDENT_CAP, spawned: serial, despawned: removed,
        authoredStatic: authoredStatics.size,
        live: [...actors.values()].map(actor => ({
          id: actor.id,
          ...(options.describe ? options.describe({
            id: actor.id,
            laneId: actor.lane?.id ?? null,
            ...(actor.lane?.snapshotId !== undefined
              ? { snapshotId: actor.lane.snapshotId } : {}),
            driver: !actor.lane && !actor.authored,
            pulling: actor.pull !== undefined,
            scolding: actor.scoldSince !== undefined
              && seconds - actor.scoldSince < 1.7,
            phone: actor.phoneSince !== undefined,
            fixture: actor.fixture,
            authored: actor.authored !== undefined,
          }) : {} as Describe),
          solid: actor.body !== undefined,
          ...actor.position,
        })),
      };
    },
    dispose() {
      for (const actor of actors.values()) release(actor);
      for (const entry of authoredStatics.values()) entry.visual.dispose();
      authoredStatics.clear();
    },
  };
}
export type PedestrianCore = ReturnType<typeof createPedestrianCore>;

export type PedestrianControllerOptions = {
  readonly lanes: readonly WorldLane[];
  /** Support height at the actor's level, null in/on water. */
  readonly supportY: (point: Point, actorY?: number) => number | null;
  readonly attach: (id: string) => ResidentVisual;
  readonly body?: (position: Point) => ResidentBody | null;
  readonly random?: () => number;
  readonly authored?: readonly AuthoredPedestrian[];
  readonly authoredCap?: number;
  readonly authoredAdmissionPerSecond?: number;
  readonly authoredStaticAttach?: (id: string) => ResidentVisual;
  /** Ejected traffic-driver reserve (F149 takeover, original: 2). */
  readonly driverReserve?: number;
};

/**
 * Custom-map adapter over the shared core: WorldSource foot lanes
 * with declared junction topology, support-height foot placement,
 * density-target culling off-screen, plain-geometry vehicle threats.
 * No original coordinate is consulted here.
 */
export function createPedestrianController(options: PedestrianControllerOptions) {
  return createPedestrianCore({
    lanes: options.lanes.map(lane => ({
      id: lane.id, points: lane.points, next: lane.next,
    })),
    supportY: (point, actorY) => options.supportY(point, actorY),
    attach: options.attach,
    ...(options.body ? { body: options.body } : {}),
    ...(options.random ? { random: options.random } : {}),
    ...(options.authored ? { authored: options.authored } : {}),
    ...(options.authoredCap !== undefined
      ? { authoredCap: options.authoredCap } : {}),
    ...(options.authoredAdmissionPerSecond !== undefined
      ? { authoredAdmissionPerSecond: options.authoredAdmissionPerSecond }
      : {}),
    ...(options.authoredStaticAttach
      ? { authoredStaticAttach: options.authoredStaticAttach } : {}),
    ...(options.driverReserve !== undefined
      ? { driverReserve: options.driverReserve } : {}),
    cullExcess: true,
    describe: view => ({ lane: view.laneId, authored: view.authored,
      driver: view.driver, pulling: view.pulling }),
  });
}
export type PedestrianController = ReturnType<typeof createPedestrianController>;
