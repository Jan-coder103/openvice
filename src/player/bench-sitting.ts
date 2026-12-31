/** Bench sitting: seat geometry plus the sit/stand state machine.
 *
 * A seat's yaw is the direction a seated player faces (local +Z, the
 * scenery placement convention: backrest at local -Z, seat front at +Z).
 * `y` is the ground height under the bench; `seatHeight` is the seat
 * surface above that ground. The composition root owns physics: it
 * disposes the walking capsule while seated (like vehicle boarding) and
 * validates a stand candidate before asking for the stand transition,
 * so this module stays pure and testable. */

export interface BenchSeat {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yaw: number;
  /** Half the bench length along local X. */
  readonly halfLength: number;
  readonly seatHeight: number;
}

export interface BenchCandidate {
  readonly seat: BenchSeat;
  /** Approach offset along the bench, clamped onto the seat segment. */
  readonly u: number;
  readonly distance: number;
}

export type BenchPhase = 'idle' | 'sitting' | 'seated' | 'standing';

interface Point3 { readonly x: number; readonly y: number; readonly z: number }

/** Capsule-centre height above the ground for a standing player. */
const STAND_CENTER_Y = .9;
/** Seat-pose centre height for a standard .45 m seat; taller seats lift
 * the pose so the rig's fixed seat drop lands the hips on the surface. */
const SEAT_CENTER_Y = .868;
const STANDARD_SEAT_HEIGHT = .45;
/** Hips sit slightly behind the bench centre, clear of the backrest. */
const SEAT_V = -.06;
const SIT_SECONDS = .38;
const STAND_SECONDS = .34;
/** Prompt range from the seat segment, front or side approach only. */
const PROMPT_RANGE = 1.45;
const PROMPT_BACK_LIMIT = -.35;
const MOVE_NEUTRAL = .15;
const MOVE_STAND = .35;

const clamp = (value: number, lo: number, hi: number) =>
  Math.max(lo, Math.min(hi, value));
const smooth = (t: number) => t * t * (3 - 2 * t);
const wrapAngle = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));

/** World point at local bench coordinates (u along the bench, v in front). */
export function benchLocalPoint(seat: BenchSeat, u: number, v: number): { x: number; z: number } {
  const cos = Math.cos(seat.yaw), sin = Math.sin(seat.yaw);
  return { x: seat.x + u * cos + v * sin, z: seat.z - u * sin + v * cos };
}

/** Local bench coordinates of a world point. */
export function benchLocalCoords(seat: BenchSeat, point: { readonly x: number; readonly z: number }):
  { u: number; v: number } {
  const dx = point.x - seat.x, dz = point.z - seat.z;
  const cos = Math.cos(seat.yaw), sin = Math.sin(seat.yaw);
  return { u: dx * cos - dz * sin, v: dx * sin + dz * cos };
}

/** Capsule-centre pose of a player seated at offset `u` on this bench. */
export function benchSeatPose(seat: BenchSeat, u: number): Point3 {
  const at = benchLocalPoint(seat, u, SEAT_V);
  return { ...at, y: seat.y + SEAT_CENTER_Y + Math.max(0, seat.seatHeight - STANDARD_SEAT_HEIGHT) };
}

/** Stand spots to try, best first: in front of the seat, then wider in
 * front, offset fronts, both bench ends, and finally behind the bench.
 * The caller validates each with physics, so a blocked front (parked
 * car, resident) falls through instead of soft-locking the player. */
export function benchExitCandidates(seat: BenchSeat, u: number): readonly Point3[] {
  const end = seat.halfLength + .78;
  const locals: readonly (readonly [number, number])[] = [
    [u, .82], [u, 1.08], [u - .72, .88], [u + .72, .88],
    [-end, 0], [end, 0], [u, -.98],
  ];
  return locals.map(([lu, lv]) => ({ ...benchLocalPoint(seat, lu, lv), y: seat.y + STAND_CENTER_Y }));
}

export function createBenchSitting(seats: readonly BenchSeat[]) {
  let phase: BenchPhase = 'idle';
  let seat: BenchSeat | null = null;
  let seatU = 0;
  let progress = 0;
  let from: Point3 = { x: 0, y: 0, z: 0 };
  let fromYaw = 0;
  let to: Point3 = { x: 0, y: 0, z: 0 };
  let toYaw = 0;
  let moveArmed = false;
  let exit: Point3 | null = null;
  let exitYaw = 0;
  // Previous/current rendered pose for fixed-step interpolation.
  let previous = { position: from, yaw: 0, amount: 0 };
  let current = { position: from, yaw: 0, amount: 0 };

  const sample = () => {
    const t = phase === 'seated' ? 1 : phase === 'idle' ? 0 : smooth(clamp(progress, 0, 1));
    const amount = phase === 'standing' ? 1 - t : t;
    const arc = phase === 'sitting' || phase === 'standing' ? Math.sin(Math.PI * t) * .05 : 0;
    return {
      position: {
        x: from.x + (to.x - from.x) * t,
        y: from.y + (to.y - from.y) * t + arc,
        z: from.z + (to.z - from.z) * t,
      },
      yaw: fromYaw + wrapAngle(toYaw - fromYaw) * t,
      amount,
    };
  };
  const refresh = () => { previous = current; current = sample(); };

  return {
    /** Nearest bench the player can sit on from this capsule centre. */
    nearby(point: Point3): BenchCandidate | null {
      let best: BenchCandidate | null = null;
      for (const candidate of seats) {
        const height = point.y - candidate.y;
        if (height < .3 || height > 1.6) continue;
        const { u, v } = benchLocalCoords(candidate, point);
        if (v < PROMPT_BACK_LIMIT) continue;
        const clampedU = clamp(u, -candidate.halfLength, candidate.halfLength);
        const distance = Math.hypot(u - clampedU, v);
        if (distance > PROMPT_RANGE) continue;
        if (!best || distance < best.distance
          || (distance === best.distance && candidate.id < best.seat.id)) {
          best = { seat: candidate, u: clampedU, distance };
        }
      }
      return best;
    },
    sit(candidate: BenchCandidate, fromPoint: Point3, fromFacing: number): void {
      if (phase !== 'idle') return;
      seat = candidate.seat;
      // Sit near the approach point, keeping hips off the bench ends.
      const limit = Math.max(0, seat.halfLength - .35);
      seatU = clamp(candidate.u, -limit, limit);
      from = { ...fromPoint };
      fromYaw = fromFacing;
      to = benchSeatPose(seat, seatU);
      toYaw = seat.yaw;
      progress = 0;
      moveArmed = false;
      exit = null;
      phase = 'sitting';
      current = sample();
      previous = current;
    },
    /** Begin standing toward a physics-validated exit pose. */
    stand(exitPose: Point3): void {
      if (phase !== 'seated' || !seat) return;
      from = benchSeatPose(seat, seatU);
      fromYaw = seat.yaw;
      to = { ...exitPose };
      toYaw = seat.yaw;
      exit = to;
      exitYaw = seat.yaw;
      progress = 0;
      phase = 'standing';
      current = sample();
      previous = current;
    },
    /** Advance one fixed step. `stand-requested` fires while a fresh
     * movement input is held seated; the caller validates an exit and
     * calls `stand`, or leaves the player seated to retry. `stood`
     * fires once when the stand transition completes. */
    step(seconds: number, moveMagnitude: number): 'stood' | 'stand-requested' | null {
      if (phase === 'idle') return null;
      if (phase === 'seated') {
        if (moveMagnitude < MOVE_NEUTRAL) moveArmed = true;
        refresh();
        return moveArmed && moveMagnitude > MOVE_STAND ? 'stand-requested' : null;
      }
      progress += seconds / (phase === 'sitting' ? SIT_SECONDS : STAND_SECONDS);
      if (progress < 1) { refresh(); return null; }
      progress = 1;
      refresh();
      if (phase === 'sitting') { phase = 'seated'; return null; }
      phase = 'idle';
      seat = null;
      return 'stood';
    },
    /** Death/respawn: drop any sit/stand transition without an exit
     * event, so no stale phase recreates a walker afterwards. */
    reset(): void {
      phase = 'idle';
      seat = null;
      exit = null;
      progress = 0;
      moveArmed = false;
    },
    active: () => phase !== 'idle',
    phase: () => phase,
    seatId: () => seat?.id ?? null,
    exitCandidates: (): readonly Point3[] => seat ? benchExitCandidates(seat, seatU) : [],
    /** Validated exit pose/yaw, retained after `stood` for walker recreation. */
    exitPose: (): { position: Point3; yaw: number } | null =>
      exit ? { position: exit, yaw: exitYaw } : null,
    /** Interpolated capsule-centre pose and bench-pose amount 0..1. */
    pose(alpha = 1): { position: Point3; yaw: number; amount: number } | null {
      if (phase === 'idle') return null;
      const t = clamp(alpha, 0, 1);
      return {
        position: {
          x: previous.position.x + (current.position.x - previous.position.x) * t,
          y: previous.position.y + (current.position.y - previous.position.y) * t,
          z: previous.position.z + (current.position.z - previous.position.z) * t,
        },
        yaw: previous.yaw + wrapAngle(current.yaw - previous.yaw) * t,
        amount: previous.amount + (current.amount - previous.amount) * t,
      };
    },
  };
}
