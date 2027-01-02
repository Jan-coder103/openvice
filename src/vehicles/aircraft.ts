/** Fixed-step arcade aircraft controls. Height is the art's ground-contact datum. */
export interface AircraftState {
  readonly x: number; readonly y: number; readonly z: number; readonly yaw: number;
  readonly speed: number; readonly verticalSpeed: number; readonly grounded: boolean;
}
export interface AircraftInput { readonly throttle: number; readonly turn: number; readonly lift: number }
export interface FlightEnvironment {
  landingAt(x: number, z: number, yaw: number): number | null;
  canMoveTo(x: number, y: number, z: number, yaw: number): boolean;
  /** F149 terrain datum under the craft, absolute Y. Custom-map terrain
   * reaches 64 m, so altitude limits are relative to it. Default 0,
   * which reproduces the original world exactly. */
  groundY?(x: number, z: number, yaw: number): number;
  /** Absolute ceiling Y. Default groundY + FLIGHT_CEILING. */
  ceilingY?(x: number, z: number, yaw: number): number;
}
/** Altitude band above the terrain datum: hover floor and ceiling. */
export const FLIGHT_CEILING = 24;
export const FLIGHT_MIN_ALTITUDE = 4;
export const AIRCRAFT_GROUND = .08;
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
const approach = (value: number, target: number, delta: number) => value + clamp(target - value, -delta, delta);

export function stepHelicopter(s: AircraftState, input: AircraftInput, dt: number, env: FlightEnvironment): AircraftState {
  const targetVertical = clamp(input.lift, -1, 1) * (input.lift >= 0 ? 6 : 3.5);
  if (s.grounded && targetVertical <= 0) return s;
  const verticalSpeed = approach(s.verticalSpeed, targetVertical, 12 * dt);
  const yaw = s.yaw + (s.grounded ? 0 : clamp(input.turn, -1, 1) * 1.3 * dt);
  const speed = approach(s.speed, clamp(input.throttle, -1, 1) * (input.throttle >= 0 ? 15 : 6), 13 * dt);
  const x = s.x + Math.sin(yaw) * speed * dt, z = s.z + Math.cos(yaw) * speed * dt;
  const floor = env.landingAt(x, z, yaw);
  const ground = env.groundY?.(x, z, yaw) ?? 0;
  const ceiling = env.ceilingY?.(x, z, yaw) ?? ground + FLIGHT_CEILING;
  const minAltitude = ground + FLIGHT_MIN_ALTITUDE;
  const y = clamp(s.y + verticalSpeed * dt, floor ?? minAltitude, ceiling);
  const landed = floor !== null && y <= floor && Math.abs(speed) <= 1 && verticalSpeed < 0;
  // Do not snap upwards when leaving supported ground at low altitude or down through a moving landing.
  if ((floor === null && s.y < minAltitude) || (floor !== null && y <= floor && !landed)) {
    const hoverY = Math.min(ceiling, s.y + Math.max(0, verticalSpeed) * dt);
    if (!env.canMoveTo(s.x, hoverY, s.z, s.yaw)) return { ...s, speed: 0, verticalSpeed: 0 };
    return { ...s, y: hoverY, speed: 0, verticalSpeed: hoverY > s.y ? verticalSpeed : 0, grounded: s.grounded && hoverY === s.y };
  }
  if (!env.canMoveTo(x, y, z, yaw)) return { ...s, speed: 0, verticalSpeed: 0 };
  return { x, y, z, yaw, speed: landed ? 0 : speed,
    verticalSpeed: landed || y === ceiling || (floor === null && y === minAltitude) ? 0 : verticalSpeed, grounded: landed };
}

export function interpolateAircraft(a: AircraftState, b: AircraftState, alpha: number): AircraftState {
  const mix = (x: number, y: number) => x + (y - x) * alpha;
  const delta = Math.atan2(Math.sin(b.yaw - a.yaw), Math.cos(b.yaw - a.yaw));
  return { ...b, x: mix(a.x, b.x), y: mix(a.y, b.y), z: mix(a.z, b.z), yaw: a.yaw + delta * alpha };
}
