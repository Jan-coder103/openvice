import { createVehicleInstance } from '../vehicles/index.ts';
import { VEHICLE_DRIVER } from '../vehicles/interaction.ts';
import type { VehiclePose } from '../vehicles/index.ts';
import type { DrivingVelocity } from '../physics/vehicle.ts';
import { LAND_CARS } from '../world/parking.ts';
import { sampleLane } from './lanes.ts';
import type { JunctionGate, TrafficPlan } from './junctions.ts';
import type { Point } from '../world/island.ts';

export const TAXI = { ...LAND_CARS[0], id: 'taxi' } as const;
export const TAXI_HAIL_RADIUS = 12;
const PICKUP_WINDOW_SECONDS = 12;
const JUNCTION_MARGIN = 5;

export function isTaxiStopped({ vx, vz, yawRate }: DrivingVelocity): boolean {
  return Math.hypot(vx, vz) <= .35 && Math.abs(yawRate) <= .2;
}

export function canStopTaxiAt(progress: number, gates: readonly JunctionGate[]): boolean {
  return gates.every(gate => progress < gate.enter - JUNCTION_MARGIN || progress > gate.exit + JUNCTION_MARGIN);
}

/** Set a braking target beyond the conflict area, never a stop inside it. */
export function taxiStopTarget(progress: number, speed: number, length: number, gates: readonly JunctionGate[]): number | null {
  const end = length - 3.4;
  // Normal 3 m/s^2 braking distance is speed^2/(2*3), plus a small margin.
  let stop = Math.min(end, progress + Math.max(.6, speed * speed / 6 + .5));
  // Junction gates are ordered along the lane; one margin can overlap the next.
  for (const gate of gates) {
    if (stop >= gate.enter - JUNCTION_MARGIN && stop <= gate.exit + JUNCTION_MARGIN) {
      stop = gate.exit + JUNCTION_MARGIN + 1;
    }
  }
  return stop <= end ? stop : null;
}

/**
 * Project onto the reachable parts of fitted routes, outside conflict margins.
 * Prefer the shorter drive if two route variants share the same projected stop.
 */
export function nearestTaxiDestination(point: Point, from: number, routes: readonly TrafficPlan[],
  safeGround: (point: ReturnType<typeof sampleLane>) => boolean):
  { plan: TrafficPlan; progress: number; point: Point; distance: number } | null {
  if (!Number.isFinite(point.x) || !Number.isFinite(point.z)) return null;
  let best: { plan: TrafficPlan; progress: number; point: Point; distance: number } | null = null;
  for (const plan of routes) {
    const { lane, gates } = plan;
    const finish = lane.length - 4;
    let start = Math.max(from, plan.turn?.end ?? 0);
    function consider(lo: number, hi: number) {
      if (lo > hi) return;
      for (const { from: a, to: b, start, end } of lane.edges) {
        if (end < lo) continue;
        if (start > hi) break;
        const span = end - start;
        const projected = start + ((point.x - a.x) * (b.x - a.x) + (point.z - a.z) * (b.z - a.z)) / span;
        const progress = Math.max(lo, start, Math.min(hi, end, projected));
        const sample = sampleLane(lane, progress);
        const distance = Math.hypot(point.x - sample.x, point.z - sample.z);
        const improves = !best || distance < best.distance - 1e-6 ||
          (Math.abs(distance - best.distance) <= 1e-6 && progress < best.progress);
        if (improves && safeGround(sample)) best = { plan, progress, point: {x:sample.x,z:sample.z}, distance };
      }
    }
    for (const gate of gates) {
      const end = gate.enter - JUNCTION_MARGIN - 1;
      if (end >= start) consider(start, Math.min(end, finish));
      start = Math.max(start, gate.exit + JUNCTION_MARGIN + 1);
    }
    if (start <= finish) consider(start, finish);
  }
  return best;
}

/** NPC driver ownership never changes; only the passenger seat is interactive. */
export function createTaxiRide(id: string, pose: VehiclePose, driver = `npc:${id}`) {
  const vehicle = createVehicleInstance(id, TAXI, pose);
  vehicle.occupy('driver', driver);
  let stop: number | null = null;
  let stopTime = 0;
  let passenger = false;
  let selecting: number | null = null;
  let destination: number | null = null;
  return {
    tick(dt: number) {
      if (stop !== null) {
        stopTime -= dt;
        if (stopTime <= 0) stop = null;
      }
    },
    hail(target: number | null) {
      if (passenger || stop !== null || target === null) return false;
      stop = target;
      stopTime = PICKUP_WINDOW_SECONDS;
      return true;
    },
    board(holdAt?: number) {
      if (!vehicle.occupy('passenger', VEHICLE_DRIVER)) return false;
      passenger = true;
      stop = null;
      selecting = holdAt ?? null;
      return true;
    },
    selectDestination(target: number) {
      if (!passenger || !Number.isFinite(target)) return false;
      destination = target;
      selecting = stop = null;
      return true;
    },
    cancelSelection() { selecting = null; },
    destination: () => destination,
    requestExit(target: number | null) {
      if (passenger && target !== null && stop === null) {
        destination = selecting = null;
        stop = target;
        stopTime = 20;
      }
    },
    cancelExit() { if (passenger) stop = null; },
    leave(progress: number) {
      if (!vehicle.vacate('passenger', VEHICLE_DRIVER)) return false;
      passenger = false;
      destination = selecting = null;
      stop = progress;
      stopTime = 2.5;
      return true;
    },
    hasPassenger: () => passenger,
    stop: () => selecting ?? destination ?? stop,
    exitPending: () => passenger && stop !== null,
    snapshot: () => ({ occupants: vehicle.snapshot().occupants,
      phase: passenger ? stop !== null ? 'dropoff' : selecting !== null ? 'selecting' : destination !== null ? 'destination' : 'riding'
        : stop === null ? 'available' : 'pickup' }),
    dispose: vehicle.dispose,
  };
}
