import type { LightPhase } from '../rendering/day-night.ts';
import { sampleIsland } from '../world/island.ts';
import { DOWNTOWN } from '../world/downtown.ts';
import { CIVIC } from '../world/civic-square.ts';
import { DOWNTOWN_SHOPS } from '../world/downtown-shops.ts';
import { eastRoadCenter } from '../world/east-island.ts';
import type { Bounds, Point } from '../world/island.ts';
import type { TrafficCandidate } from '../traffic/traffic.ts';

const schedule = {
  dawn:  { residents: 10, traffic: 4, retailGap: 14, parked: 0 },
  day:   { residents: 15, traffic: 10, retailGap: 0, parked: 0 },
  dusk:  { residents: 10, traffic: 4, retailGap: 19, parked: 0 },
  night: { residents: 5, traffic: 2, retailGap: 48, parked: 3 },
} as const;

export const routineFor = (phase: LightPhase) => schedule[phase];

const diner = DOWNTOWN_SHOPS.find(shop => shop.diner)!;
export const downtownRoutineArea = (p: Point): boolean =>
  p.x >= DOWNTOWN.west && p.x <= DOWNTOWN.east && p.z >= DOWNTOWN.northEnd && p.z <= DOWNTOWN.southEnd;
export const civicPlazaRoutineArea = (p: Point): boolean =>
  p.x >= CIVIC.plaza.l && p.x <= CIVIC.plaza.r && p.z >= CIVIC.plaza.n && p.z <= CIVIC.plaza.s;
const nearDining = (p: Point) => Math.abs(p.x - diner.x) < 20 && p.z > diner.backZ && p.z < diner.frontZ + 14;
const nearSquare = (p: Point) => Math.abs(p.x - CIVIC.center.x) < 26 && p.z >= CIVIC.plaza.n - 8 && p.z <= CIVIC.plaza.s + 8;

// Two dusk-only approaches reuse the plaza's real side paving and fit
// through the bollard gaps. They stop short of the fountain and benches.
export const civicVisitWalks = [-1, 1].map(side => Array.from({ length: 31 }, (_, i) => ({
  x: CIVIC.center.x + side * (15 - .33 * i), z: CIVIC.center.z + side,
})));

export function retailRoutineGap(phase: LightPhase | undefined, id: string): number {
  if (!phase) return 0;
  if (id !== diner.id) return routineFor(phase).retailGap;
  return { dawn: 24, day: 8, dusk: 0, night: 58 }[phase];
}

const residential = (p: Point) => Math.abs(p.z - sampleIsland(p.x).spine) > 16;
export function residentRoutineOffset(phase: LightPhase, p: Point): number {
  if (downtownRoutineArea(p)) {
    if (phase === 'dusk') return nearSquare(p) ? -35 : nearDining(p) ? -24 : 9;
    if (phase === 'day') return nearDining(p) ? -19 : nearSquare(p) ? -7 : 3;
    if (phase === 'night') return nearSquare(p) || nearDining(p) ? 28 : 0;
    return nearSquare(p) ? 9 : 0;
  }
  const local = residential(p);
  if (phase === 'day') return local ? 5 : 0;
  if (phase === 'dusk' || phase === 'night') return local ? 0 : 14;
  return local ? 0 : 8;
}

export function routineDirection(phase: LightPhase, forward: Point, back: Point): 1 | -1 | undefined {
  if (phase !== 'dawn' && phase !== 'dusk') return undefined;
  if (downtownRoutineArea(forward) && downtownRoutineArea(back)) {
    if (phase === 'dusk') {
      const target = nearDining(forward) || nearDining(back) ? diner.door.entrance : CIVIC.center;
      const delta = Math.hypot(back.x - target.x, back.z - target.z)
        - Math.hypot(forward.x - target.x, forward.z - target.z);
      return Math.abs(delta) < .75 ? undefined : delta > 0 ? 1 : -1;
    }
  }
  const fromBoulevard = (p: Point) => Math.abs(p.z - (downtownRoutineArea(p) ? eastRoadCenter(p.x) : sampleIsland(p.x).spine));
  const delta = fromBoulevard(forward) - fromBoulevard(back);
  if (Math.abs(delta) < .75) return undefined;
  return (phase === 'dusk' ? delta > 0 : delta < 0) ? 1 : -1;
}

export function trafficRoutineOffset(phase: LightPhase, site: TrafficCandidate): number {
  if (downtownRoutineArea(site)) {
    const boulevard = site.lane.kind === 'boulevard';
    const diningCorridor = Math.abs(site.x - diner.x) < 80 && site.z > -212 && site.z < -104;
    if (phase === 'day' && diningCorridor) {
      const incoming = (diner.x - site.x) * site.dx + (diner.frontZ - site.z) * site.dz > 6;
      return (boulevard ? -16 : -7) - (incoming ? 12 : 0);
    }
    if (phase === 'night') return boulevard ? 0 : 19;
    if (phase === 'dusk') return boulevard ? 8 : 0;
  }
  if (phase === 'day') return site.lane.kind === 'boulevard' ? 0 : 17;
  if (phase === 'dawn' || phase === 'dusk') return site.lane.kind === 'boulevard' ? 9 : 0;
  return 0;
}

export function parkedRoutineIsHidden(bounds: Bounds, view: Bounds): boolean {
  const margin = 4;
  return bounds.min.x > view.max.x + margin || bounds.max.x < view.min.x - margin ||
    bounds.min.z > view.max.z + margin || bounds.max.z < view.min.z - margin;
}
