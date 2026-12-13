import { ANGLER_POINT, ANGLER_WATER, ANGLER_WATCH, ANGLER_WATCH_START } from '../world/neighborhood-sites.ts';
import type { ResidentPose } from '../pedestrians/index.ts';

const clamp = (n: number) => Math.max(0, Math.min(1, n));
const tween = (n: number) => { const t = clamp(n); return t * t * (3 - 2 * t); };

export function sampleAngler(seconds: number) {
  const pulling = seconds >= 2.8 && seconds < 6.0;
  const landed = seconds >= 6.0;
  const lift = tween((seconds - 2.8) / 2.0);
  const inward = tween((seconds - 3.1) / 2.8);
  const turn = landed ? tween((seconds - 6) / 1) : 0;
  const liftPose = landed ? 1 - tween((seconds - 6) / .95) : lift;
  const fish = {
    x: ANGLER_WATER.x + (ANGLER_POINT.x - ANGLER_WATER.x) * inward,
    y: -.22 + lift * (1.55 + Math.sin(seconds * 19) * .10),
    z: ANGLER_WATER.z + (ANGLER_POINT.z - .53 - ANGLER_WATER.z) * inward,
    shown: pulling,
  };
  const walkIn = tween((seconds - 2.1) / 2.2);
  const walkOut = tween((seconds - 7) / 2.9);
  const here = walkIn * (1 - walkOut);
  const angler: ResidentPose = { ...ANGLER_POINT, yaw: Math.PI - turn * .35,
    footY: .081, motion: 'idle', seconds, fishingLift: liftPose };
  const watcher: ResidentPose = {
    x: ANGLER_WATCH_START.x + (ANGLER_WATCH.x - ANGLER_WATCH_START.x) * here,
    z: ANGLER_WATCH_START.z + (ANGLER_WATCH.z - ANGLER_WATCH_START.z) * here,
    footY: .081, seconds, yaw: walkOut > 0 ? -1.86 : walkIn < 1 ? 1.90 : 2.32,
    motion: (walkIn > 0 && walkIn < 1) || (walkOut > 0 && walkOut < 1) ? 'walk' : 'idle',
  };
  return { phase: landed ? 'finished' : pulling ? 'catch' : 'waiting', fish, angler, watcher };
}
export type AnglerSample = ReturnType<typeof sampleAngler>;
