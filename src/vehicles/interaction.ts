import type { VehicleDefinition, VehiclePose } from './index.ts';

export const VEHICLE_ENTRY_RADIUS = 3.4;
export const VEHICLE_DRIVER = 'player';
export interface ExitCandidate { readonly x: number; readonly z: number }

/** Side doors first, then the nose/tail fallback. Keep a capsule-sized margin. */
export function vehicleExitCandidates(definition: VehicleDefinition, pose: VehiclePose, scale: number): readonly ExitCandidate[] {
  const x = definition.size[0] * scale / 2 + .76, z = definition.size[2] * scale / 2 + .76;
  const cos = Math.cos(pose.yaw), sin = Math.sin(pose.yaw);
  return ([[-x, .35], [x, .35], [0, -z], [0, z]] as const).map(([localX, localZ]) => ({
    x: pose.position[0] + localX * cos + localZ * sin,
    z: pose.position[2] - localX * sin + localZ * cos,
  }));
}
