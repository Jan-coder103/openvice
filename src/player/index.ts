import type { GroundDirections, PhysicsPose } from '../core/index';
import { movementAxes } from '../input/movement.ts';
import type { Movement } from '../input/movement.ts';
import type { PhysicsSimulation } from '../physics/index';
import { approachCurbLift } from '../world/island.ts';

export const WALK_SPEED = 4;
export const SPRINT_SPEED = 6.5;
export const SWIM_SPEED = 2;
export const SWIM_CENTER_Y = .35;
const DEFAULT_SHORE_REACH = [.8] as const;
export interface SwimmingEnvironment {
  /** Raised-sidewalk height at a point (0 at grade); figures step onto it. */
  curbHeightAt?(position: { readonly x: number; readonly z: number }): number;
  isWater(position: PhysicsPose['position']): boolean;
  /** Swim capsule centre height here (pit lake below grade). */
  swimCenterYAt?(position: { readonly x: number; readonly z: number }): number;
  /** Shore support height when it is not at grade (pit floor). */
  shoreSupportAt?(position: { readonly x: number; readonly z: number }): number | undefined;
  isShore(position: { readonly x: number; readonly z: number }): boolean;
  isReady(position: { readonly x: number; readonly z: number }): boolean;
  readonly initialSwimming?: boolean;
  /** Optional validated shore probes for terrain with a larger support
   * footprint than the swimmer's lookahead. Extended probes must sweep
   * the capsule at landing height to avoid climbing through barriers. */
  readonly shoreReach?: readonly number[];
}
export const PLAYER_HALF_EXTENTS = Object.freeze({ x: 0.35, y: 0.9, z: 0.35 });

/** R006/R035: player movement intent; collision implementation belongs to physics. */
export function createWalkingController(
  physics: Pick<PhysicsSimulation, 'createCharacter' | 'setCharacterVelocity' | 'getPose' | 'removeBody' | 'setCharacterSwimming' | 'findCharacterStand' | 'shiftCharacter'>,
  directions: GroundDirections,
  stepSeconds: number,
  position: PhysicsPose['position'],
  swimming?: SwimmingEnvironment,
): {
  step(actions: Movement, pace?:number): void;
  getPose(alpha?: number): PhysicsPose;
  physicsBody(): ReturnType<PhysicsSimulation['createCharacter']>;
  getSnapshot(): { readonly disposed: boolean; readonly locomotion: 'walking' | 'swimming' };
  dispose(): void;
} {
  if (!Number.isFinite(stepSeconds) || stepSeconds <= 0) throw new Error('Invalid walking timestep.');
  const { right, up } = directions;
  if (![right.x, right.z, up.x, up.z].every(Number.isFinite)
    || Math.abs(Math.hypot(right.x, right.z) - 1) > 1e-6
    || Math.abs(Math.hypot(up.x, up.z) - 1) > 1e-6
    || Math.abs(right.x * up.x + right.z * up.z) > 1e-6) throw new Error('Invalid walking directions.');
  let body = physics.createCharacter(position, PLAYER_HALF_EXTENTS);
  let inWater = swimming?.initialSwimming ?? false;
  // Additive curb lift on the at-grade capsule: stepping onto a raised
  // sidewalk raises the whole figure (visual, camera, collision) by the
  // curb height over a few fixed steps; elevated floors keep their own
  // height because only the lift delta is ever applied.
  const curbTarget = (at: PhysicsPose['position']) =>
    !inWater && swimming?.curbHeightAt && at.y - curbLift < 1.8
      ? swimming.curbHeightAt(at) : 0;
  let curbLift = 0;
  curbLift = curbTarget(position);
  if (curbLift) physics.shiftCharacter(body, curbLift);
  // At-grade capsule centre the lift is added to; refreshed while the
  // figure rests at grade, so decks/ramps keep their own support.
  let supportY = position.y, previousY = position.y + curbLift;
  let disposed = false;
  const assertActive = (): void => { if (disposed) throw new Error('Walking controller disposed.'); };
  return {
    step(actions, pace=1) {
      assertActive();
      const { horizontal, forward } = movementAxes(actions);
      const length = Math.max(1, Math.hypot(horizontal, forward));
      let dx = (horizontal * right.x + forward * up.x) / length;
      let dz = (horizontal * right.z + forward * up.z) / length;
      if (swimming) {
        const current = physics.getPose(body).position;
        if (!inWater && swimming.isWater(current)) inWater = true;
        if (inWater && (dx || dz)) {
          for (const reach of swimming.shoreReach ?? DEFAULT_SHORE_REACH) {
            const shore = { x: current.x + dx * reach, z: current.z + dz * reach };
            if (!swimming.isShore(shore) || !swimming.isReady(shore)) continue;
            const support = swimming.shoreSupportAt?.(shore);
            const stand = support === undefined
              ? physics.findCharacterStand(shore, PLAYER_HALF_EXTENTS, body)
              : physics.findCharacterStand(shore, PLAYER_HALF_EXTENTS, body,
                swimming.shoreReach !== undefined, support);
            if (!stand) continue;
            const next = physics.createCharacter(stand, PLAYER_HALF_EXTENTS);
            physics.removeBody(body);
            body = next;
            inWater = false;
            curbLift = curbTarget(stand);
            supportY = stand.y;
            previousY = stand.y + curbLift;
            if (curbLift) physics.shiftCharacter(body, curbLift);
            break;
          }
        }
        // A swimmer cannot move beneath dry ground while a landing is unavailable.
        if (inWater && !swimming.isWater({ ...current, x: current.x + dx * .4, z: current.z + dz * .4 })) {
          dx = dz = 0;
        }
        physics.setCharacterSwimming(body, inWater,
          swimming.swimCenterYAt?.(current) ?? SWIM_CENTER_Y);
      }
      if (swimming?.curbHeightAt) {
        const at = physics.getPose(body).position;
        // Refresh while grounded: a descending ramp (quarry haul road)
        // drops more than a centimetre per step, and a stale support
        // would hold the capsule walking on air at the old level.
        if (curbLift === 0 && Math.abs(at.y - previousY) < .06) supportY = at.y;
        const nextLift = approachCurbLift(curbLift, curbTarget(at), stepSeconds);
        let dy = nextLift - curbLift;
        // The physics floor stays at grade, so hold the capsule at
        // support+lift while near it; gravity alone would sink it back
        // through the visual sidewalk. Far above/below (falls, decks)
        // the lift never teleports the figure.
        const desiredY = supportY + nextLift;
        if ((curbLift > 0 || nextLift > 0) && supportY < 1.2
          && at.y + dy < desiredY && at.y > desiredY - .3)
          dy = desiredY - at.y;
        if (dy !== 0) physics.shiftCharacter(body, dy);
        curbLift = nextLift;
        previousY = at.y + dy;
      }
      const speed = inWater ? SWIM_SPEED : pace<1 ? WALK_SPEED*pace : actions.sprint ? SPRINT_SPEED : WALK_SPEED;
      physics.setCharacterVelocity(body, {
        x: dx * speed,
        z: dz * speed,
      });
    },
    physicsBody(){assertActive();return body;},
    getPose(alpha) { assertActive(); return physics.getPose(body, alpha); },
    getSnapshot: () => ({ disposed, locomotion: inWater ? 'swimming' : 'walking', curbLift }),
    dispose() {
      if (disposed) return;
      disposed = true;
      physics.removeBody(body);
    },
  };
}
