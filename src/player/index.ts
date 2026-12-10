import type { GroundDirections, PhysicsPose } from '../core/index';
import type { InputSnapshot } from '../input/index';
import type { PhysicsSimulation } from '../physics/index';

export const WALK_SPEED = 4;
export const SPRINT_SPEED = 6.5;
export const SWIM_SPEED = 2;
export const SWIM_CENTER_Y = .35;
export interface SwimmingEnvironment {
  isWater(position: PhysicsPose['position']): boolean;
  isShore(position: { readonly x: number; readonly z: number }): boolean;
  isReady(position: { readonly x: number; readonly z: number }): boolean;
  readonly initialSwimming?: boolean;
}
export const PLAYER_HALF_EXTENTS = Object.freeze({ x: 0.35, y: 0.9, z: 0.35 });

/** R006/R035: player movement intent; collision implementation belongs to physics. */
export function createWalkingController(
  physics: Pick<PhysicsSimulation, 'createCharacter' | 'setCharacterVelocity' | 'getPose' | 'removeBody' | 'setCharacterSwimming' | 'findCharacterStand'>,
  directions: GroundDirections,
  stepSeconds: number,
  position: PhysicsPose['position'],
  swimming?: SwimmingEnvironment,
): {
  step(actions: Omit<InputSnapshot, 'sprint'> & { readonly sprint?: boolean }, pace?:number): void;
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
  let disposed = false;
  const assertActive = (): void => { if (disposed) throw new Error('Walking controller disposed.'); };
  return {
    step(actions, pace=1) {
      assertActive();
      const horizontal = Number(actions.moveRight) - Number(actions.moveLeft);
      const forward = Number(actions.moveUp) - Number(actions.moveDown);
      const length = Math.max(1, Math.hypot(horizontal, forward));
      let dx = (horizontal * right.x + forward * up.x) / length;
      let dz = (horizontal * right.z + forward * up.z) / length;
      if (swimming) {
        const current = physics.getPose(body).position;
        if (!inWater && swimming.isWater(current)) inWater = true;
        if (inWater && (dx || dz)) {
          const shore = { x: current.x + dx * .8, z: current.z + dz * .8 };
          if (swimming.isShore(shore) && swimming.isReady(shore)) {
            const stand = physics.findCharacterStand(shore, PLAYER_HALF_EXTENTS, body);
            if (stand) {
              const next = physics.createCharacter(stand, PLAYER_HALF_EXTENTS);
              physics.removeBody(body);
              body = next;
              inWater = false;
            }
          }
        }
        // A swimmer cannot move beneath dry ground while a landing is unavailable.
        if (inWater && !swimming.isWater({ ...current, x: current.x + dx * .4, z: current.z + dz * .4 })) {
          dx = dz = 0;
        }
        physics.setCharacterSwimming(body, inWater, SWIM_CENTER_Y);
      }
      const speed = inWater ? SWIM_SPEED : pace<1 ? WALK_SPEED*pace : actions.sprint ? SPRINT_SPEED : WALK_SPEED;
      physics.setCharacterVelocity(body, {
        x: dx * speed,
        z: dz * speed,
      });
    },
    physicsBody(){assertActive();return body;},
    getPose(alpha) { assertActive(); return physics.getPose(body, alpha); },
    getSnapshot: () => ({ disposed, locomotion: inWater ? 'swimming' : 'walking' }),
    dispose() {
      if (disposed) return;
      disposed = true;
      physics.removeBody(body);
    },
  };
}
