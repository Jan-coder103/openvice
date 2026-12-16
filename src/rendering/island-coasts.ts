import { attribute, positionWorld, smoothstep, varying } from 'three/tsl';
import { EAST_ISLAND, eastNorthShore, eastSouthShore } from '../world/east-island.ts';
import { HARBOR, ISLAND_SECTIONS, sampleIsland } from '../world/island.ts';

export const COAST_ATTRIBUTE = 'islandCoasts';
const boundary = (ISLAND_SECTIONS.at(-1)![0] + EAST_ISLAND.west) / 2;

function profiles(x: number): readonly [north: number, south: number, northBeach: number, southBeach: number] {
  if (x >= boundary) return [eastNorthShore(x), eastSouthShore(x), 4, 9];
  const sample = sampleIsland(x);
  return [sample.bay, sample.ocean, 0, sample.beach];
}

/**
 * Sample the authored coast at the clipped terrain vertices. Natural strips
 * are already split at the coastline's profile knots, so interpolation gives
 * exact shore distances inside a strip, independent of tile size or order.
 * Cache the two edge samples for each unique X during a tile's construction.
 */
export function islandCoastVertices(positions: Float32Array): Float32Array {
  const values = new Float32Array(positions.length / 3 * 4);
  const samples = new Map<number, ReturnType<typeof profiles>>();
  for (let i = 0, j = 0; i < positions.length; i += 3, j += 4) {
    const x = positions[i]!, z = positions[i + 2]!;
    let sample = samples.get(x);
    if (!sample) {
      sample = profiles(x);
      samples.set(x, sample);
    }
    values[j] = sample[0] - z;
    values[j + 1] = z - sample[1];
    values[j + 2] = sample[2];
    values[j + 3] = sample[3];
  }
  return values;
}

const distances = varying(attribute(COAST_ATTRIBUTE, 'vec4'));

export function islandCoastNodes() {
  const north = distances.x.greaterThan(distances.y);
  const waterward = distances.x.max(distances.y);
  const beachWidth = north.select(distances.z, distances.w);
  const x = positionWorld.x;
  const shelfEnd = x.greaterThanEqual(boundary).select(20, north.select(14, 19));
  const harbor = north.select(smoothstep(HARBOR.mouthWest, HARBOR.mouthWest + 5, x)
    .mul(smoothstep(HARBOR.mouthEast - 5, HARBOR.mouthEast, x).oneMinus()), 0);
  return { waterward, beachward: waterward.add(beachWidth), beachWidth, shelfEnd, harbor };
}
