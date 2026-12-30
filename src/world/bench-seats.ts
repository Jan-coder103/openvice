import type { BenchSeat } from '../player/bench-sitting.ts';
import type { SceneryPlacement } from './scenery.ts';
import { WATERFRONT } from './downtown-waterfront.ts';
import { HOSPITAL } from './hospital.ts';
import catalogPlacements from './catalog-placement-data.json' with { type: 'json' };

/** Every sittable bench in the main world, derived from the same
 * placements that render and collide so seats cannot drift from art:
 * street park benches and wooden promenade/civic/district benches from
 * the scenery plan, the catalog village-green benches, the waterfront
 * slatted benches and the hospital garden benches. Seat heights are the
 * measured seat surfaces (both bench GLBs top out at .45 m). */

const SCENERY_BENCHES: Readonly<Record<string, { halfLength: number; seatHeight: number }>> = {
  'park-bench-dc8b62': { halfLength: .9, seatHeight: .45 },
  'wooden-bench-661da4': { halfLength: .8, seatHeight: .45 },
};

/** Village green centre the catalog benches face. */
const VILLAGE_GREEN = { x: 843, z: -219 };

export function createBenchSeats(placements: readonly SceneryPlacement[]): readonly BenchSeat[] {
  const seats: BenchSeat[] = [];
  for (const placement of placements) {
    const bench = SCENERY_BENCHES[placement.model];
    if (!bench) continue;
    const [x, y, z] = placement.position;
    seats.push({ id: placement.id, x, y, z, yaw: placement.yaw, ...bench });
  }
  // Catalog tile art: a backless seat slab (2 x .5 m, top at .55 m)
  // whose long axis runs along X, facing the village green.
  for (const placement of catalogPlacements) {
    if (placement.id !== 'procedural-village-bench') continue;
    const [x, , z] = placement.position as [number, number, number];
    seats.push({
      id: `village:bench@${x},${z}`, x, y: 0, z,
      yaw: z < VILLAGE_GREEN.z ? 0 : Math.PI,
      halfLength: 1, seatHeight: .55,
    });
  }
  for (const [index, at] of WATERFRONT.benches.entries()) {
    seats.push({
      id: `waterfront:bench-${index}`, x: at.x, z: at.z,
      y: at.z >= WATERFRONT.join ? .058 : .025,
      yaw: 0, halfLength: 1.2, seatHeight: .49,
    });
  }
  for (const bench of HOSPITAL.benches)
    seats.push({ ...bench, y: 0 });
  return seats;
}
