/** F048: presentation observes successful seat transfers; it owns no physics or occupants. */
export type TransferPhase = 'enter' | 'exit';
export type TransferVehicle = 'road' | 'boat' | 'air';
export interface TransferPoint {
  readonly x: number; readonly y: number; readonly z: number; readonly yaw: number;
}
export interface VehicleTransferSample extends TransferPoint {
  readonly phase: TransferPhase; readonly progress: number;
}

const durations: Record<TransferVehicle, number> = { road: .5, boat: .56, air: .6 };
const lifts: Record<TransferVehicle, number> = { road: .13, boat: .24, air: .20 };
const smooth = (t: number) => t * t * (3 - 2 * t);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const shortestYaw = (a: number, b: number, t: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;

export function createVehicleTransfer() {
  let track: { phase: TransferPhase; mode: TransferVehicle; start: number; from: TransferPoint } | null = null;
  function sample(time: number, target: TransferPoint): VehicleTransferSample | null {
    if (!track) return null;
    const { phase, mode, start, from } = track;
    const progress = Math.max(0, (time - start) / durations[mode]);
    if (progress >= 1) return null;
    const eased = smooth(progress);
    const distance = Math.hypot(target.x - from.x, target.z - from.z);
    const facing = distance > .12 ? Math.atan2(target.x - from.x, target.z - from.z) : target.yaw;
    const turnAt = phase === 'enter' ? .4 : .55;
    const yaw = progress < turnAt ? shortestYaw(from.yaw, facing, smooth(progress / turnAt))
      : shortestYaw(facing, target.yaw, smooth((progress - turnAt) / (1 - turnAt)));
    return { phase, progress, x: mix(from.x, target.x, eased), z: mix(from.z, target.z, eased),
      y: mix(from.y, target.y, eased) + lifts[mode] * 4 * eased * (1 - eased), yaw };
  }
  return {
    /** Use the previously displayed path as the origin if a fast reversal interrupts it. */
    begin(phase: TransferPhase, mode: TransferVehicle, time: number, before: TransferPoint) {
      track = { phase, mode, start: time, from: sample(time, before) ?? before };
    },
    sample,
    active(time: number) { return track !== null && time - track.start < durations[track.mode]; },
    clear() { track = null; },
  };
}
