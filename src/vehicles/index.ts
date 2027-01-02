import { applyVehicleImpact, vehicleDamageAt, UNDAMAGED_VEHICLE } from './damage.ts';
import type { VehicleDamage } from './damage';
import {
  applyVehicleControllerImpact, createVehicleController,
  repairVehicleController, stepVehicleDamageCountdown,
} from './controller.ts';
import type { VehicleControllerEvent, VehicleControllerState }
  from './controller.ts';
import { vehicleDefinitionFor } from './definitions.ts';
export { applyVehicleImpact, UNDAMAGED_VEHICLE, DAMAGE_TUNING, explosionPlayerDamage } from './damage.ts';
export type { VehicleDamage } from './damage';

/** Shared vehicle data and ownership. No engine handles or driving logic. */
export type VehicleMedium = 'land' | 'water' | 'air';
export type VehicleSeat = { readonly id: string; readonly role: 'driver' | 'passenger' };
export interface VehicleDefinition<M extends VehicleMedium = VehicleMedium> {
  readonly id: string;
  readonly medium: M;
  readonly model: string;
  /** Metres in local width, height, length order. Local forward is +Z. */
  readonly size: readonly [number, number, number];
  readonly seats: readonly VehicleSeat[];
}
export interface VehiclePose {
  readonly position: readonly [number, number, number];
  readonly yaw: number;
}
export interface VehicleSnapshot {
  readonly id: string;
  readonly definition: string;
  readonly medium: VehicleMedium;
  readonly pose: VehiclePose;
  readonly state: 'active' | 'released';
  readonly occupants: Readonly<Record<string, string>>;
  readonly damage: VehicleDamage;
}

/** Resident vehicle state. Streaming cannot release occupied vehicles; session
 * shutdown may do so after the owning world has ended. */
export function createVehicleInstance(id: string, definition: VehicleDefinition, pose: VehiclePose, integrity = 1,
  options: { readonly controller?: VehicleControllerState } = {}) {
  const seatIds = new Set(definition.seats.map(s => s.id));
  if (!id || !definition.id || !definition.model || seatIds.size !== definition.seats.length
    || seatIds.has('') || definition.seats.filter(s => s.role === 'driver').length !== 1
    || !definition.size.every(value => Number.isFinite(value) && value > 0)
    || ![...pose.position, pose.yaw].every(Number.isFinite)) throw new Error('Invalid vehicle data.');
  const placement: VehiclePose = Object.freeze({ position: Object.freeze([...pose.position] as [number, number, number]),
    yaw: pose.yaw });
  const occupants = new Map<string, string>();
  let released = false;
  // F149: damage/fuel live in the shared vehicle controller, never in
  // a second instance-local copy. Adapters may pass a controller with
  // site geometry; otherwise one is created from the definition. The
  // unavailable plane (#205) keeps the legacy damage fields only.
  const kind = vehicleDefinitionFor(definition.id);
  const controller: VehicleControllerState | null = options.controller
    ?? (kind?.available ? createVehicleController(kind,
      { x: pose.position[0], y: pose.position[1], z: pose.position[2],
        yaw: pose.yaw }, { integrity }) : null);
  let damage = vehicleDamageAt(integrity);
  let smokingSeconds = 0;
  let wreckSeconds = 0;
  const currentDamage = (): VehicleDamage => controller?.damage ?? damage;
  return {
    /** The shared controller owning damage/fuel/motion, or null for
     * the unavailable plane. */
    controller: (): VehicleControllerState | null => controller,
    applyImpact(impactSpeed: number): void {
      if (released) throw new Error('Vehicle released.');
      if (controller) { applyVehicleControllerImpact(controller, impactSpeed); return; }
      if (!damage.exploded) damage = applyVehicleImpact(damage, impactSpeed);
    },
    repair() {
      if (released) throw new Error('Vehicle released.');
      if (controller) { repairVehicleController(controller); return; }
      damage = UNDAMAGED_VEHICLE;
      smokingSeconds = 0;
      wreckSeconds = 0;
    },
    /**
     * F114: once smoking, the vehicle explodes after 20 s of smoking.
     * Repair (integrity back above the smoke threshold) cancels the
     * countdown; further impacts do not restart it. Returns 'exploded'
     * exactly once, on the step the countdown expires.
     */
    stepDamage(dt: number): 'exploded' | null {
      return this.stepDamageEvents(dt).includes('exploded') ? 'exploded' : null;
    },
    /** Countdown events ('exploded' once, then 'wreck-expired' once
     * WRECK_DESPAWN_SECONDS later) from the shared controller. */
    stepDamageEvents(dt: number): readonly VehicleControllerEvent[] {
      if (released || !Number.isFinite(dt) || dt <= 0 || dt > .1) return [];
      if (controller) return stepVehicleDamageCountdown(controller, dt);
      // Legacy plane path: same countdown arithmetic, no controller.
      const events: VehicleControllerEvent[] = [];
      if (!damage.exploded) {
        if (!damage.smoking) smokingSeconds = 0;
        else if ((smokingSeconds += dt) >= 20 - 1e-9) {
          damage = vehicleDamageAt(0, true);
          wreckSeconds = 0;
          events.push('exploded');
        }
      } else if (wreckSeconds < 6) {
        wreckSeconds += dt;
        if (wreckSeconds >= 6 - 1e-9) {
          wreckSeconds = 6;
          events.push('wreck-expired');
        }
      }
      return events;
    },
    smokingSeconds: () => controller?.smokingSeconds ?? smokingSeconds,
    getDamage: currentDamage,
    occupy(seat: string, actor: string): boolean {
      if (released || !actor || !seatIds.has(seat) || occupants.has(seat) || [...occupants.values()].includes(actor)) return false;
      occupants.set(seat, actor);
      return true;
    },
    vacate(seat: string, actor: string): boolean {
      if (released || occupants.get(seat) !== actor) return false;
      return occupants.delete(seat);
    },
    tryRelease(): boolean {
      if (occupants.size) return false;
      released = true;
      return true;
    },
    dispose(): void { occupants.clear(); released = true; },
    snapshot(): VehicleSnapshot {
      return { id, definition: definition.id, medium: definition.medium, pose: placement,
        state: released ? 'released' : 'active', occupants: Object.fromEntries(occupants), damage: currentDamage() };
    },
  };
}
