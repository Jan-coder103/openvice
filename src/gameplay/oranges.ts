import { ORANGE_BAG, ORANGE_FRUIT } from '../world/neighborhood-sites.ts';
import type { Point } from '../world/island.ts';
import type { ResidentPose } from '../pedestrians/index.ts';

const last = ORANGE_FRUIT.at(-1)!;
const STEP_SECONDS = 1.15, FIRST_PICK = 1.5, WAITING = FIRST_PICK + (ORANGE_FRUIT.length - 1) * STEP_SECONDS;
const HELP_UNTIL = WAITING + 12;
const blend = (from: Point, to: Point, f: number) => ({
  x: from.x + (to.x - from.x) * f, z: from.z + (to.z - from.z) * f,
});
const near = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z) <= 1.25;

export const orangeMessage = { pickup: 'Pick up orange', return: 'Return orange', thanks: 'Thanks for helping!' } as const;

export function createOrangeSpill() {
  let seconds = 0, carried = false, delivered = false;
  let thanksUntil = -1;
  const waitingAt = ORANGE_FRUIT.at(-2)!;
  function action(point: Point) {
    if (delivered || seconds < WAITING || seconds >= HELP_UNTIL) return undefined;
    if (carried) return near(point, waitingAt) ? 'return' as const : undefined;
    return near(point, last) ? 'pickup' as const : undefined;
  }
  return {
    advance(age: number) {
      seconds = Math.max(seconds, age);
      if (seconds >= HELP_UNTIL) carried = false;
    },
    action,
    interact(point: Point): boolean {
      const current = action(point);
      if (!current) return false;
      if (current === 'pickup') carried = true;
      else { carried = false; delivered = true; thanksUntil = seconds + 3; }
      return true;
    },
    thanks(point: Point) { return seconds < thanksUntil && near(point, waitingAt); },
    sample() {
      const pickupIndex = Math.floor(Math.max(0, seconds - FIRST_PICK) / STEP_SECONDS);
      const waiting = seconds >= WAITING && seconds < HELP_UNTIL && !delivered;
      const selfCollect = !delivered && seconds >= HELP_UNTIL;
      let point: Point = ORANGE_BAG, yaw = Math.PI, motion: ResidentPose['motion'] = 'idle', bend = 0;
      if (seconds >= FIRST_PICK && pickupIndex < ORANGE_FRUIT.length - 1) {
        const from = pickupIndex === 0 ? ORANGE_BAG : ORANGE_FRUIT[pickupIndex - 1]!;
        const to = ORANGE_FRUIT[pickupIndex]!;
        const fraction = Math.min(1, ((seconds - FIRST_PICK) / STEP_SECONDS - pickupIndex) * 1.8);
        point = blend(from, to, fraction);
        yaw = Math.atan2(to.x - from.x, to.z - from.z);
        motion = fraction < 1 ? 'walk' : 'idle';
        bend = fraction >= 1 ? Math.sin(Math.PI * Math.min(1, (seconds - FIRST_PICK - pickupIndex * STEP_SECONDS - .64) / .51)) : 0;
      } else if (waiting || delivered) point = waitingAt;
      else if (selfCollect) {
        const walk = Math.min(1, (seconds - HELP_UNTIL) / .8);
        point = blend(waitingAt, last, walk); motion = walk < 1 ? 'walk' : 'idle';
        bend = walk >= 1 && seconds < HELP_UNTIL + 1.4 ? .8 : 0;
      }
      const fruits = ORANGE_FRUIT.map((end, i) => {
        const roll = Math.max(0, Math.min(1, (seconds - i * .06) / .88));
        const ground = blend(ORANGE_BAG, end, 1 - (1 - roll) ** 2);
        return { ...ground, y: .13 + (1 - roll) * .44 + Math.sin(roll * Math.PI * 2) ** 2 * .10 * (1 - roll),
          shown: i < ORANGE_FRUIT.length - 1 ? seconds < FIRST_PICK + (i + 1) * STEP_SECONDS
            : !carried && !delivered && seconds < HELP_UNTIL + 1.4 };
      });
      const pose: ResidentPose = { ...point, yaw, motion, seconds, eventBend: Math.max(0, bend) };
      const phase = delivered ? 'returned' : selfCollect && seconds >= HELP_UNTIL + 1.4 ? 'finished'
        : selfCollect ? 'self-pickup' : carried ? 'carried' : waiting ? 'waiting' : 'collecting';
      return { phase, fruits, pose };
    },
  };
}

export type OrangeSample = ReturnType<ReturnType<typeof createOrangeSpill>['sample']>;
