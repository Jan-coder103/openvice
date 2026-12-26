import { eastRoadCenter } from '../world/east-island.ts';

export const RESOLUTION_DRIVE_MODE = 'resolution-drive';
export const DRIVE_STEPS = 480;
export const DRIVE_TARGET_MPS = 17;
export const DRIVE_LANE_OFFSET = 3.6;
export const GROUND_DRIVE_STEPS = 1200; // 20 seconds of fixed-step motion
export const GROUND_DRIVE_TARGET_MPS = 10;
export const groundDriveCar = { x: 1090, z: eastRoadCenter(1090) + DRIVE_LANE_OFFSET,
  yaw: Math.atan2(2, eastRoadCenter(1091) - eastRoadCenter(1089)) };
const clamp = (x: number, min: number, max: number) => Math.max(min, Math.min(max, x));

/** Follow the existing eastbound Downtown lane with the ordinary arcade car. */
export function resolutionDriveControls(x: number, z: number, yaw: number, speed: number, targetMps = DRIVE_TARGET_MPS) {
  const look = 8 + speed * .42;
  const heading = Math.atan2(look, eastRoadCenter(x + look) + DRIVE_LANE_OFFSET - z);
  const delta = Math.atan2(Math.sin(heading - yaw), Math.cos(heading - yaw));
  return {
    steer: clamp(delta * 2.4, -.35, .35),
    throttle: clamp((targetMps - speed) * .46, 0, 1),
    brake: clamp((speed - targetMps - .5) * .28, 0, .35),
  };
}
export const driveLaneError = (x: number, z: number) => Math.abs(z - eastRoadCenter(x) - DRIVE_LANE_OFFSET);
