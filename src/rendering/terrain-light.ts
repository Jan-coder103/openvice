import { Vector3 } from 'three/webgpu';
import { attribute, float, renderGroup, uniform, varying } from 'three/tsl';
import type { DayNightSample } from './day-night.ts';
import type { SunShadow } from './shadows.ts';

export const FACE_ATTRIBUTE = 'terrainFacing';
export const WATER_ATTRIBUTE = 'terrainWater';

/** Geometry only: compute a flat normal once per streamed triangle, not once per light position. */
export function terrainFacing(positions: Float32Array) {
  const facing = new Float32Array(positions.length), water = new Float32Array(positions.length / 3);
  for (let i = 0; i < positions.length; i += 9) {
    const ax = positions[i + 3]! - positions[i]!, ay = positions[i + 4]! - positions[i + 1]!,
      az = positions[i + 5]! - positions[i + 2]!;
    const bx = positions[i + 6]! - positions[i]!, by = positions[i + 7]! - positions[i + 1]!,
      bz = positions[i + 8]! - positions[i + 2]!;
    const x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx;
    const length = Math.hypot(x, y, z) || 1;
    // Water surfaces only: sea shallows/harbor/shelf just below
    // grade, plus the F123 pit lake flat at y=-7. Dry geometry
    // below grade (quarry benches/floor) is never water.
    const ys = [positions[i + 1]!, positions[i + 4]!, positions[i + 7]!];
    const submerged = ys.every(y => y < 0 && y > -.2)
      || ys.every(y => Math.abs(y + 7) < .01);
    for (let j = i; j < i + 9; j += 3) {
      facing[j] = x / length; facing[j + 1] = y / length; facing[j + 2] = z / length;
      // F091: encode normalized depth (0 dry, ~0.6 harbor, ~0.87 shallows, 1 shelf).
      water[j / 3] = submerged
        ? positions[j + 1]! < -1 ? .87
          : Math.min(1, Math.max(.2, -positions[j + 1]! / .15))
        : 0;
    }
  }
  return { facing, water };
}

export function createTerrainLight(shadows?: SunShadow) {
  // The sun/terrain state varies by render, never by tile.
  const direction = uniform(new Vector3()).setGroup(renderGroup);
  const fill = uniform(new Vector3()).setGroup(renderGroup);
  const beam = uniform(new Vector3()).setGroup(renderGroup);
  const waterBlend = uniform(1).setGroup(renderGroup);
  // Dot product stays in the vertex stage. Only shadow visibility needs per-pixel lookup.
  const exposure = varying(attribute(FACE_ATTRIBUTE, 'vec3').dot(direction).clamp(0, 1));
  const strength = attribute(WATER_ATTRIBUTE, 'float').greaterThan(.01).select(waterBlend, 1);
  const visibility = shadows?.visibility ?? float(1);
  return {
    grade: () => fill.add(beam.mul(exposure).mul(visibility)).mul(strength).add(strength.oneMinus()),
    update(sample: DayNightSample): void {
      direction.value.set(sample.direction.x, sample.direction.y, sample.direction.z);
      fill.value.set(...sample.terrainFill);
      beam.value.set(...sample.terrainBeam);
      waterBlend.value = sample.waterBlend;
    },
  };
}

export type TerrainLight = ReturnType<typeof createTerrainLight>;
