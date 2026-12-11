export interface VehicleDamage {
  readonly integrity: number;
  readonly accelerationScale: number;
  readonly smoking: boolean;
  readonly disabled: boolean;
}

/** Provisional arcade thresholds (R046), in collision-induced metres/second.
 * Ignore small contacts and engine pressure against a wall. No time-based decay. */
export const DAMAGE_TUNING = Object.freeze({ safeImpactSpeed: 3, destructiveImpactSpeed: 19,
  smokeIntegrity: .55, disabledIntegrity: .15 });
export const UNDAMAGED_VEHICLE: VehicleDamage = Object.freeze({ integrity: 1,
  accelerationScale: 1, smoking: false, disabled: false });

export function applyVehicleImpact(state: VehicleDamage, impactSpeed: number): VehicleDamage {
  if (!Number.isFinite(impactSpeed) || impactSpeed < 0) throw new Error('Invalid vehicle impact.');
  const impact = Math.max(0, impactSpeed - DAMAGE_TUNING.safeImpactSpeed);
  if (impact === 0 || state.integrity === 0) return state;
  const integrity = Math.max(0, state.integrity
    - (impact / (DAMAGE_TUNING.destructiveImpactSpeed - DAMAGE_TUNING.safeImpactSpeed)) ** 2);
  return vehicleDamageAt(integrity);
}

export function vehicleDamageAt(integrity: number): VehicleDamage {
  if (!Number.isFinite(integrity) || integrity < 0 || integrity > 1) throw new Error('Invalid vehicle integrity.');
  if (integrity === 1) return UNDAMAGED_VEHICLE;
  const disabled = integrity <= DAMAGE_TUNING.disabledIntegrity;
  return Object.freeze({ integrity, accelerationScale: disabled ? 0 : integrity,
    smoking: integrity <= DAMAGE_TUNING.smokeIntegrity, disabled });
}
