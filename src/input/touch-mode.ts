/**
 * F149/F064 touch mode policy, shared by both runtimes: every operable
 * vehicle kind is touch-drivable. Land and water kinds (car,
 * motorcycle, bicycle, boat, jet ski) use the drive layout (stick
 * steers, Gas/Brake pedals); the helicopter uses the flight layout
 * (stick turns, Forward/Back, hold Lift up/down). 'other' stays for
 * seated modes without touch driving (taxi passenger).
 */
export type TouchMode = 'walk' | 'drive' | 'flight' | 'other';

export function touchModeForVehicleKind(
  kind: string | null | undefined,
): TouchMode {
  if (!kind) return 'walk';
  return kind === 'helicopter' ? 'flight' : 'drive';
}

/** Held Lift buttons as a -1..1 lift command; both held cancels out. */
export function touchLiftValue(up: boolean, down: boolean): number {
  return Number(up) - Number(down);
}

/** Keyboard lift (Space/Shift) plus touch lift, clamped to -1..1. */
export function combinedLift(keyboard: number, touch: number): number {
  const value = (Number.isFinite(keyboard) ? keyboard : 0)
    + (Number.isFinite(touch) ? touch : 0);
  return Math.max(-1, Math.min(1, value));
}
