import { applyVehicleImpact, vehicleDamageAt, UNDAMAGED_VEHICLE, DAMAGE_TUNING } from './damage.ts';
import type { VehicleDamage } from './damage';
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
export function createVehicleInstance(id: string, definition: VehicleDefinition, pose: VehiclePose, integrity = 1) {
  const seatIds = new Set(definition.seats.map(s => s.id));
  if (!id || !definition.id || !definition.model || seatIds.size !== definition.seats.length
    || seatIds.has('') || definition.seats.filter(s => s.role === 'driver').length !== 1
    || !definition.size.every(value => Number.isFinite(value) && value > 0)
    || ![...pose.position, pose.yaw].every(Number.isFinite)) throw new Error('Invalid vehicle data.');
  const placement: VehiclePose = Object.freeze({ position: Object.freeze([...pose.position] as [number, number, number]),
    yaw: pose.yaw });
  const occupants = new Map<string, string>();
  let released = false;
  let damage = vehicleDamageAt(integrity);
  let smokingSeconds = 0;
  return {
    applyImpact(impactSpeed: number): void {
      if (released) throw new Error('Vehicle released.');
      if (!damage.exploded) damage = applyVehicleImpact(damage, impactSpeed);
    },
    repair() {
      if (released) throw new Error('Vehicle released.');
      damage = UNDAMAGED_VEHICLE;
      smokingSeconds = 0;
    },
    /**
     * F114: once smoking, the vehicle explodes after 20 s of smoking.
     * Repair (integrity back above the smoke threshold) cancels the
     * countdown; further impacts do not restart it. Returns 'exploded'
     * exactly once, on the step the countdown expires.
     */
    stepDamage(dt: number): 'exploded' | null {
      if (released || damage.exploded || !Number.isFinite(dt) || dt <= 0) return null;
      if (!damage.smoking) { smokingSeconds = 0; return null; }
      smokingSeconds += dt;
      if (smokingSeconds < DAMAGE_TUNING.explosionDelaySeconds) return null;
      damage = vehicleDamageAt(0, true);
      return 'exploded';
    },
    smokingSeconds: () => smokingSeconds,
    getDamage: (): VehicleDamage => damage,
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
        state: released ? 'released' : 'active', occupants: Object.fromEntries(occupants), damage };
    },
  };
}
