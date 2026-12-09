import type { GroundDirections, PhysicsPose } from '../core/index';
import type { InputSnapshot } from '../input/index';
import type { PhysicsSimulation } from '../physics/index';

export const WALK_SPEED = 4;
export const SPRINT_SPEED = 6.5;
export const PLAYER_HALF_EXTENTS = Object.freeze({ x: 0.35, y: 0.9, z: 0.35 });

/** R006/R035: player movement intent; collision implementation belongs to physics. */
export function createWalkingController(
  physics: Pick<PhysicsSimulation, 'createCharacter' | 'setCharacterVelocity' | 'getPose' | 'removeBody'>,
  directions: GroundDirections,
  stepSeconds: number,
  position: PhysicsPose['position'],
): {
  step(actions: Omit<InputSnapshot, 'sprint'> & { readonly sprint?: boolean }): void;
  getPose(alpha?: number): PhysicsPose;
  getSnapshot(): { readonly disposed: boolean };
  dispose(): void;
} {
  if (!Number.isFinite(stepSeconds) || stepSeconds <= 0) throw new Error('Invalid walking timestep.');
  const { right, up } = directions;
  if (![right.x, right.z, up.x, up.z].every(Number.isFinite)
    || Math.abs(Math.hypot(right.x, right.z) - 1) > 1e-6
    || Math.abs(Math.hypot(up.x, up.z) - 1) > 1e-6
    || Math.abs(right.x * up.x + right.z * up.z) > 1e-6) throw new Error('Invalid walking directions.');
  const body = physics.createCharacter(position, PLAYER_HALF_EXTENTS);
  let disposed = false;
  const assertActive = (): void => { if (disposed) throw new Error('Walking controller disposed.'); };
  return {
    step(actions) {
      assertActive();
      const horizontal = Number(actions.moveRight) - Number(actions.moveLeft);
      const forward = Number(actions.moveUp) - Number(actions.moveDown);
      const length = Math.max(1, Math.hypot(horizontal, forward));
      const speed = (actions.sprint ? SPRINT_SPEED : WALK_SPEED) / length;
      physics.setCharacterVelocity(body, {
        x: (horizontal * right.x + forward * up.x) * speed,
        z: (horizontal * right.z + forward * up.z) * speed,
      });
    },
    getPose(alpha) { assertActive(); return physics.getPose(body, alpha); },
    getSnapshot: () => ({ disposed }),
    dispose() {
      if (disposed) return;
      disposed = true;
      physics.removeBody(body);
    },
  };
}
