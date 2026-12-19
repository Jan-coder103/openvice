export interface VehicleDamage {
  readonly integrity: number;
  readonly accelerationScale: number;
  readonly smoking: boolean;
  readonly disabled: boolean;
  /** F114: burned-out wreck after the smoking countdown expired. */
  readonly exploded: boolean;
}

/** Provisional arcade thresholds (R046), in collision-induced metres/second.
 * Ignore small contacts and engine pressure against a wall. No time-based decay. */
export const DAMAGE_TUNING = Object.freeze({ safeImpactSpeed: 3, destructiveImpactSpeed: 19,
  smokeIntegrity: .55, disabledIntegrity: .15, explosionDelaySeconds: 20,
  explosionRadiusMetres: 9, explosionMaxPlayerDamage: 65 });
export const UNDAMAGED_VEHICLE: VehicleDamage = Object.freeze({ integrity: 1,
  accelerationScale: 1, smoking: false, disabled: false, exploded: false });

export function applyVehicleImpact(state: VehicleDamage, impactSpeed: number): VehicleDamage {
  if (!Number.isFinite(impactSpeed) || impactSpeed < 0) throw new Error('Invalid vehicle impact.');
  const impact = Math.max(0, impactSpeed - DAMAGE_TUNING.safeImpactSpeed);
  if (impact === 0 || state.integrity === 0) return state;
  const integrity = Math.max(0, state.integrity
    - (impact / (DAMAGE_TUNING.destructiveImpactSpeed - DAMAGE_TUNING.safeImpactSpeed)) ** 2);
  return vehicleDamageAt(integrity);
}

export function vehicleDamageAt(integrity: number, exploded = false): VehicleDamage {
  if (!Number.isFinite(integrity) || integrity < 0 || integrity > 1) throw new Error('Invalid vehicle integrity.');
  if (integrity === 1) return UNDAMAGED_VEHICLE;
  const disabled = exploded || integrity <= DAMAGE_TUNING.disabledIntegrity;
  return Object.freeze({ integrity: exploded ? 0 : integrity,
    accelerationScale: disabled ? 0 : integrity,
    smoking: !exploded && integrity <= DAMAGE_TUNING.smokeIntegrity, disabled, exploded });
}

/** F114 explosion damage to the player: linear falloff to the radius edge. */
export function explosionPlayerDamage(distance: number): number {
  if (!Number.isFinite(distance) || distance >= DAMAGE_TUNING.explosionRadiusMetres) return 0;
  const falloff = 1 - Math.max(0, distance) / DAMAGE_TUNING.explosionRadiusMetres;
  return Math.round(DAMAGE_TUNING.explosionMaxPlayerDamage * falloff);
}
