import { VEHICLE_ENTRY_RADIUS } from '../vehicles/interaction.ts';

/**
 * F149 shared traffic-takeover policy: one eligibility/release rule
 * for the original residency and city traffic, so a custom map can
 * never let the player take a vehicle the original would refuse.
 *
 * Original rule (F051): only ordinary traffic variants 0-2 (minivan,
 * pickup, delivery van) can be taken over. Service variants 3-6
 * (garbage truck, bus, ambulance, bicycle) are never takeover
 * targets, even though their kinds are drivable as authored
 * placements. The police response cruiser is not traffic in either
 * runtime and cannot be taken over; the original yard cruiser is
 * parked loot entered normally, not a takeover. The marked taxi
 * keeps its ride interaction unless takeover is explicit and the cab
 * is empty and unreserved (city traffic has no taxi).
 */
export const TAKEOVER_MAX_ADOPTED = 6;
/** Adopted cars release once this far away and out of view. */
export const ADOPTED_RELEASE_DISTANCE = 75;

export interface TakeoverCandidateState {
  readonly variant: number;
  /** Horizontal speed, m/s. */
  readonly speed: number;
  readonly yawRate: number;
  /** Player distance to the vehicle centre, metres. */
  readonly distance: number;
  /** Absolute height difference player vs vehicle centre, metres. */
  readonly heightDelta: number;
  /** Reach ray from the player to the hull is clear. */
  readonly reachable: boolean;
  /** Taxi session state, when the candidate is the marked cab. */
  readonly taxi?: {
    readonly explicit: boolean;
    readonly hasPassenger: boolean;
    readonly reserved: boolean;
  };
}

/** Stopped gate shared with the taxi boarding check. */
export function takeoverStopped(speed: number, yawRate: number): boolean {
  return Math.abs(speed) <= .35 && Math.abs(yawRate) <= .2;
}

export function takeoverEligible(state: TakeoverCandidateState): boolean {
  if (state.variant > 2) return false;
  if (state.taxi && (!state.taxi.explicit || state.taxi.hasPassenger
    || state.taxi.reserved)) return false;
  if (!takeoverStopped(state.speed, state.yawRate)) return false;
  return Number.isFinite(state.distance)
    && state.distance < VEHICLE_ENTRY_RADIUS
    && Math.abs(state.heightDelta) <= 1.15
    && state.reachable;
}

/** Adopted residency release: far and unseen, never while occupied. */
export function adoptedReleaseDue(state: {
  readonly distance: number;
  readonly inView: boolean;
  readonly occupied: boolean;
}): boolean {
  return !state.occupied
    && state.distance > ADOPTED_RELEASE_DISTANCE && !state.inView;
}
