import {
  civicPlazaRoutineArea, civicVisitWalks, residentRoutineOffset,
  routineDirection,
} from '../gameplay/daily-routines.ts';
import type { LightPhase } from '../rendering/day-night.ts';
import {
  approachCurbLift, curbHeightAt, PAVEMENT_Y, samplePedestrianWalks,
  surfaceAt,
} from '../world/island.ts';
import type { Bounds, Point } from '../world/island.ts';
import {
  createPedestrianCore, pedestrianTargetCount, RESIDENT_CAP,
  samplePedestrianLane, vehicleApproaches,
} from './lane-controller.ts';
import type {
  ResidentBody, ResidentVehicleHazard, ResidentVisual,
} from './lane-controller.ts';

/**
 * Original-world pedestrian adapter. The shared neutral controller
 * (spawn/walk/reactions/render) lives in `./lane-controller.ts` and
 * also runs custom maps; this file only supplies what is specific to
 * the original island: authored sidewalk strips as lanes, daily
 * routines and civic-plaza visits as spawn/dwell policy, the
 * sidewalk-encroachment vehicle-threat surface check, curb-lift foot
 * height, the reaction-inspection fixture and the ejected-driver
 * reserve. No pedestrian behavior is implemented here.
 */
export {
  DRIVER_PULL_SECONDS, pedestrianTargetCount, phoneRaiseAt, RESIDENT_CAP,
  RESIDENT_DOWN_SECONDS, RESIDENT_FALL_SECONDS, RESIDENT_GET_UP_SECONDS,
  RESIDENT_HALF_HEIGHT, RESIDENT_RADIUS,
} from './lane-controller.ts';
export type {
  ResidentBody, ResidentMotion, ResidentPose, ResidentReactionPose,
  ResidentStreetPose, ResidentThreats, ResidentVehicleHazard,
  ResidentVisual,
} from './lane-controller.ts';

/** A moving car must actually reach the resident's sidewalk, not merely pass nearby in its lane. */
export function approachingVehicle(point: Point, car: ResidentVehicleHazard): boolean {
  if (!vehicleApproaches(point, car)) return false;
  const speed = Math.hypot(car.vx, car.vz);
  const dx = car.vx / speed, dz = car.vz / speed;
  const forward = (point.x - car.x) * dx + (point.z - car.z) * dz;
  const edge = Math.max(0, forward - car.halfLength);
  // Do not react to a road car whose predicted footprint never encroaches on a sidewalk.
  return [edge, forward].some(length => [-car.halfWidth, 0, car.halfWidth].some(side =>
    surfaceAt({ x: car.x + dx * length + dz * side, z: car.z + dz * length - dx * side }) === 'concrete'));
}

export interface ResidentPath {
  readonly id: number;
  readonly points: readonly Point[];
  readonly length: number;
  readonly offsets: readonly number[];
  readonly plazaVisit?: true;
}

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
const paved = (p: Point) => [[0, 0], [.22, 0], [-.22, 0], [0, .28], [0, -.28]]
  .every(([dx, dz]) => surfaceAt({ x: p.x + dx!, z: p.z + dz! }) === 'concrete');
const midpoint = (a: Point, b: Point): Point =>
  ({ x: (a.x + b.x) * .5, z: (a.z + b.z) * .5 });
let paths: readonly ResidentPath[] | undefined;

/** Never cross an asphalt gap: each concrete run terminates before the intersection. */
export function getResidentPaths(): readonly ResidentPath[] {
  if (paths) return paths;
  const ordinary = samplePedestrianWalks();
  return paths = [...ordinary, ...civicVisitWalks].flatMap((strip, index) => {
    const runs: Point[][] = [];
    let run: Point[] = [];
    function close() {
      if (run.length >= 24) runs.push(run);
      run = [];
    }
    for (const p of strip) {
      const last = run.at(-1);
      if (!paved(p)) { close(); continue; }
      if (last && !paved(midpoint(last, p))) close();
      run.push(p);
    }
    close();
    return runs.map(points => ({ points, plazaVisit: index >= ordinary.length }));
  }).map(({ points, plazaVisit }, id) => {
    let length = 0;
    const offsets = points.map((p, i) => i ? length += distance(p, points[i - 1]!) : 0);
    return {
      id, points, offsets, length,
      ...(plazaVisit ? { plazaVisit: true as const } : {}),
    };
  });
}

export function sampleResident(path: ResidentPath, progress: number, direction: number): Point & { yaw: number } {
  return samplePedestrianLane(path.points, path.offsets, path.length,
    progress, direction);
}

export function getResidentReactionInspection() {
  const reference = { x: -40, z: 0 };
  const sites = getResidentPaths().flatMap(path => {
    const result: { path: ResidentPath; progress: number; player: Point }[] = [];
    for (let progress = 8; progress < path.length - 8; progress += 2) {
      const site = sampleResident(path, progress, 1);
      const player = sampleResident(path, progress - 3.2, 1);
      const dx = site.x - player.x, dz = site.z - player.z;
      if (Math.min(Math.abs(dx), Math.abs(dz)) < .12)
        result.push({ path, progress, player });
    }
    return result;
  });
  return sites.sort((a, b) =>
    distance(a.player, reference) - distance(b.player, reference))[0]!;
}

type ResidentOptions = {
  readonly body?: (position: Point) => ResidentBody | null;
  readonly fixture?: ReturnType<typeof getResidentReactionInspection>;
};
type ResidentSnapshotExtra = {
  scolding: boolean; phone: boolean; path: number | null;
  driver?: boolean; pulling?: boolean;
};

export function createResidents(attach: (id: string) => ResidentVisual,
    options: ResidentOptions = {}) {
  const residentPaths = getResidentPaths();
  const pathById = new Map(residentPaths.map(path => [String(path.id), path]));
  const core = createPedestrianCore<ResidentSnapshotExtra>({
    // Authored sidewalk strips are lanes without continuations:
    // residents dead-end, pause and walk back, never cross asphalt.
    lanes: residentPaths.map(path => ({
      id: String(path.id), points: path.points, snapshotId: path.id,
      ...(path.plazaVisit ? { plazaVisit: true } : {}),
    })),
    // Supported ground is concrete/grass; an ejected driver may also
    // stand on asphalt. Foot height is the pavement/curb datum.
    supportY: (point, _actorY, context) => {
      const surface = surfaceAt(point);
      return surface === 'concrete' || surface === 'grass'
        || (context?.driver && surface === 'asphalt')
        ? PAVEMENT_Y + curbHeightAt(point) : null;
    },
    attach,
    ...(options.body ? { body: options.body } : {}),
    idPrefix: 'resident:',
    minLaneLength: 0,
    spawnCellSize: 64,
    spawnSiteStep: 6,
    spawnSiteInset: 2,
    uniqueLaneSpawn: true,
    tryAllSpawnCandidates: true,
    // Civic-plaza visit lanes only admit at dusk.
    siteEligible: (site, context) =>
      !site.lane.plazaVisit || context.phase === 'dusk',
    siteRank: (site, player, context) => distance(player, site)
      + (context.phase ? residentRoutineOffset(context.phase, site) : 0)
      - (site.lane.plazaVisit ? 14 : 0),
    spawnDirection: (site, player, context) => {
      const path = pathById.get(site.lane.id)!;
      const forward = sampleResident(path, Math.min(path.length, site.s + 5), 1);
      const back = sampleResident(path, Math.max(0, site.s - 5), -1);
      return (context.phase && routineDirection(context.phase, forward, back))
        ?? (distance(forward, player) < distance(back, player) ? 1 : -1);
    },
    threatFilter: approachingVehicle,
    hopOnPlayerVehicle: true,
    walkSpacing: 1.15,
    freeSpacing: .58,
    freeMoveHazards: false,
    dwell: {
      area: (point, context) =>
        context.phase === 'dusk' && civicPlazaRoutineArea(point),
    },
    smoothFootY: (lift, position, dt) => {
      const next = approachCurbLift(lift ?? curbHeightAt(position),
        curbHeightAt(position), dt);
      return { lift: next, footY: PAVEMENT_Y + next };
    },
    witnessY: () => 1.32,
    driverReserve: 2,
    driverPullBaseY: PAVEMENT_Y,
    ...(options.fixture ? {
      fixture: {
        laneId: String(options.fixture.path.id), s: options.fixture.progress,
      },
    } : {}),
    describe: view => ({
      scolding: view.scolding, phone: view.phone,
      path: typeof view.snapshotId === 'number' ? view.snapshotId : null,
      ...(view.driver ? { driver: true, pulling: view.pulling } : {}),
    }),
  });
  return {
    ...core,
    update(player: Point, view: Bounds,
        hazards: readonly (Point & { radius: number })[],
        ready: (p: Point) => boolean, phase?: LightPhase) {
      core.update(player, view,
        phase ? pedestrianTargetCount(phase, false) : RESIDENT_CAP,
        hazards, ready, phase ? { phase } : {});
    },
  };
}
