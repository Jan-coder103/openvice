export interface PlaneState {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yaw: number;
  readonly speed: number;
  readonly verticalSpeed: number;
  readonly grounded: boolean;
}

export interface PlaneInput {
  readonly throttle: number;
  readonly turn: number;
  readonly lift: number;
}

export interface PlaneEnvironment {
  /** Return the plane's resting Y (same reference as state.y), or null off the strip. */
  runwayAt(x: number, z: number): number | null;
  /** Return false until the candidate footprint is streamed and physically clear. */
  canMoveTo(x: number, y: number, z: number, yaw: number): boolean;
  readonly runwayYaw?: number;
}

export const PLANE_TUNING = Object.freeze({ takeoffSpeed: 18, stallSpeed: 12, landingSpeed: 24,
  maxSpeed: 34, ceiling: 38, groundClearance: 3.1, minAirSpeed: 9 });

export function initialPlaneState(x: number, y: number, z: number, yaw: number): PlaneState {
  return { x, y, z, yaw, speed: 0, verticalSpeed: 0, grounded: true };
}

const control = (n: number) => Number.isFinite(n) ? Math.min(1, Math.max(-1,n)) : 0;
const approach = (value: number, target: number, amount: number) =>
  value < target ? Math.min(target, value + amount) : Math.max(target, value - amount);

/** F045: deterministic arcade plane, independent of land traction or the helicopter strategy. */
export function stepPlane(state: PlaneState, input: PlaneInput, dt: number, env: PlaneEnvironment): PlaneState {
  if (!Number.isFinite(dt) || dt <= 0 || dt > .1) return state;
  const t = PLANE_TUNING;
  const throttle = control(input.throttle), turn = control(input.turn), lift = control(input.lift);
  const acceleration = throttle > 0 ? throttle * (state.grounded ? 8.5 : 6)
    : throttle < 0 ? throttle * (state.grounded ? 10 : 4.5) : state.grounded ? -1.6 : -.85;
  const speed = Math.min(t.maxSpeed, Math.max(state.grounded ? 0 : t.minAirSpeed, state.speed + acceleration * dt));
  // Slow steering remains possible after a rejected ground roll at the strip edge.
  const turnRate = state.grounded ? .9 - Math.min(.72, speed * .04) : .78 - speed * .008;
  const yaw = state.yaw + turn * turnRate * dt;
  const x = state.x + Math.sin(yaw) * speed * dt, z = state.z + Math.cos(yaw) * speed * dt;
  const runway = env.runwayAt(x,z);
  const unblockedYaw = () => env.canMoveTo(state.x, state.y, state.z, yaw) ? yaw : state.yaw;
  const aligned = env.runwayYaw === undefined || Math.abs(Math.sin(yaw - env.runwayYaw)) <= .38;
  if (state.grounded) {
    // No leap from a stationary nose-up input, nor taxiing off the authored strip.
    if (runway === null || !env.canMoveTo(x,runway,z,yaw)) return { ...state, yaw: unblockedYaw(), speed: 0 };
    if (lift > .25 && speed >= t.takeoffSpeed && aligned && env.canMoveTo(x,runway + 3.2 * dt,z,yaw))
      return { x, y: runway + 3.2 * dt, z, yaw, speed, verticalSpeed: 3.2, grounded: false };
    return { x, y: runway, z, yaw, speed, verticalSpeed: 0, grounded: true };
  }

  const targetClimb = speed < t.stallSpeed ? -3.1 : lift >= 0 ? 5.2 * lift : 2.8 * lift;
  const verticalSpeed = approach(state.verticalSpeed, targetClimb, 9 * dt);
  const proposedY = state.y + verticalSpeed * dt;
  const canTouchDown = runway !== null && aligned && speed <= t.landingSpeed && verticalSpeed < 0;
  if (canTouchDown && proposedY <= runway && env.canMoveTo(x,runway,z,yaw))
    return { x, y: runway, z, yaw, speed, verticalSpeed: 0, grounded: true };

  // No unsupported touchdown. A low approach without a clear, aligned strip
  // levels out (or keeps its current low takeoff altitude), instead of teleporting.
  const floor = canTouchDown ? runway : Math.min(state.y, (runway ?? 0) + t.groundClearance);
  const y = Math.max(floor, Math.min(t.ceiling, proposedY));
  if (!env.canMoveTo(x,y,z,yaw)) {
    // Let the player turn away or climb in place while the forward path is blocked.
    if (y > state.y && env.canMoveTo(state.x,y,state.z,yaw))
      return { ...state, y, yaw, speed, verticalSpeed };
    return { ...state, yaw: unblockedYaw(), speed: Math.min(speed, t.stallSpeed), verticalSpeed: 0 };
  }
  return { x, y, z, yaw, speed, verticalSpeed: y === proposedY ? verticalSpeed : 0, grounded: false };
}
