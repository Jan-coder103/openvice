import { createVehicleInstance } from '../vehicles/index.ts';
import { VEHICLE_DRIVER } from '../vehicles/interaction.ts';
import type { VehiclePose } from '../vehicles/index.ts';
import type { DrivingVelocity } from '../physics/vehicle.ts';
import { LAND_CARS } from '../world/parking.ts';
import type { JunctionGate } from './junctions.ts';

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
  let stop = Math.min(end, progress + Math.max(.6, speed * speed / 8 + .5));
  // Junction gates are ordered along the lane; one margin can overlap the next.
  for (const gate of gates) {
    if (stop >= gate.enter - JUNCTION_MARGIN && stop <= gate.exit + JUNCTION_MARGIN) {
      stop = gate.exit + JUNCTION_MARGIN + 1;
    }
  }
  return stop <= end ? stop : null;
}

/** NPC driver ownership never changes; only the passenger seat is interactive. */
export function createTaxiRide(id: string, pose: VehiclePose, driver = `npc:${id}`) {
  const vehicle = createVehicleInstance(id, TAXI, pose);
  vehicle.occupy('driver', driver);
  let stop: number | null = null;
  let stopTime = 0;
  let passenger = false;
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
    board() {
      if (!vehicle.occupy('passenger', VEHICLE_DRIVER)) return false;
      passenger = true;
      stop = null;
      return true;
    },
    requestExit(target: number | null) {
      if (passenger && target !== null && stop === null) {
        stop = target;
        stopTime = 20;
      }
    },
    cancelExit() { if (passenger) stop = null; },
    leave(progress: number) {
      if (!vehicle.vacate('passenger', VEHICLE_DRIVER)) return false;
      passenger = false;
      stop = progress;
      stopTime = 2.5;
      return true;
    },
    hasPassenger: () => passenger,
    stop: () => stop,
    exitPending: () => passenger && stop !== null,
    snapshot: () => ({ occupants: vehicle.snapshot().occupants,
      phase: passenger ? stop === null ? 'riding' : 'dropoff' : stop === null ? 'available' : 'pickup' }),
    dispose: vehicle.dispose,
  };
}
