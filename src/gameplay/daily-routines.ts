import type { LightPhase } from '../rendering/day-night.ts';
import { sampleIsland } from '../world/island.ts';
import type { Bounds, Point } from '../world/island.ts';
import type { TrafficCandidate } from '../traffic/traffic.ts';

const schedule = {
  dawn:  { residents: 4, traffic: 4, retailGap: 14, parked: 0 },
  day:   { residents: 6, traffic: 6, retailGap: 0, parked: 0 },
  dusk:  { residents: 4, traffic: 4, retailGap: 19, parked: 0 },
  night: { residents: 2, traffic: 2, retailGap: 48, parked: 3 },
} as const;

export const routineFor = (phase: LightPhase) => schedule[phase];

const residential = (p: Point) => Math.abs(p.z - sampleIsland(p.x).spine) > 16;
export function residentRoutineOffset(phase: LightPhase, p: Point): number {
  const local = residential(p);
  if (phase === 'day') return local ? 5 : 0;
  if (phase === 'dusk' || phase === 'night') return local ? 0 : 14;
  return local ? 0 : 8;
}

export function routineDirection(phase: LightPhase, forward: Point, back: Point): 1 | -1 | undefined {
  if (phase !== 'dawn' && phase !== 'dusk') return undefined;
  const fromBoulevard = (p: Point) => Math.abs(p.z - sampleIsland(p.x).spine);
  const delta = fromBoulevard(forward) - fromBoulevard(back);
  if (Math.abs(delta) < .75) return undefined;
  return (phase === 'dusk' ? delta > 0 : delta < 0) ? 1 : -1;
}

export function trafficRoutineOffset(phase: LightPhase, site: TrafficCandidate): number {
  if (phase === 'day') return site.lane.kind === 'boulevard' ? 0 : 17;
  if (phase === 'dawn' || phase === 'dusk') return site.lane.kind === 'boulevard' ? 9 : 0;
  return 0;
}

export function parkedRoutineIsHidden(bounds: Bounds, view: Bounds): boolean {
  const margin = 4;
  return bounds.min.x > view.max.x + margin || bounds.max.x < view.min.x - margin ||
    bounds.min.z > view.max.z + margin || bounds.max.z < view.min.z - margin;
}
